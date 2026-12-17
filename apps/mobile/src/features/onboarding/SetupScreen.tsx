// UI: M2 — thiết lập lần đầu (3 bước). docs/19: nút chính ở chân màn (vùng ngón cái), xem trước kết quả ngay.
import { computeDepositVnd, formatVnd } from '@shotbook/shared';
import { router } from 'expo-router';
import { useEffect, useRef, useState, type MutableRefObject, type ReactNode } from 'react';
import { Alert, BackHandler, StyleSheet, Text, View } from 'react-native';
import { auth, useAuth } from '@/data/auth';
import { pushDevice } from '@/data/push';
import { ownerStore } from '@/data/store';
import { useBankForm } from '@/features/settings/BankForm';
import { formatDuration } from '@/lib/datetime';
import { appUrl, dataSource } from '@/lib/env';
import { formatMoneyInput, parsePositiveVnd } from '@/lib/money-input';
import { Banner } from '@/ui/Banner';
import { BottomBar } from '@/ui/BottomBar';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Checkbox } from '@/ui/Checkbox';
import { Choice } from '@/ui/Choice';
import { Screen } from '@/ui/Screen';
import { TopBarAction } from '@/ui/ScreenTopBar';
import { Body, ErrorText, SectionHeader } from '@/ui/Text';
import { TextField } from '@/ui/TextField';
import { commonStrings } from '@/ui/strings';
import { color, fonts, radius, spacing, text } from '@/ui/tokens';
import { suggestSlug } from './slug';
import { DEFAULT_DEPOSIT_PERCENT, onboardingStrings as s } from './strings';
import { useSlugStatus, type SlugStatus as SlugState } from './use-slug-status';

const DURATIONS = ['60', '90', '120', '180'] as const;
type Step = 1 | 2 | 3;

/** BF-01 "bỏ dở giữa chừng → lần sau quay lại bước còn thiếu": đã có hồ sơ thì vào thẳng bước 2. */
function firstStep(): Step {
  if (dataSource === 'mock') return 1;
  return ownerStore.getState().data ? 2 : 1;
}

/** Thoát thiết lập = đăng xuất rồi về màn giới thiệu; lần sau đăng nhập lại sẽ vào đúng bước còn thiếu (BF-01). */
function leaveSetup() {
  Alert.alert(s.leaveTitle, s.leaveBody, [
    { text: s.leaveStay, style: 'cancel' },
    {
      text: s.leaveConfirm,
      style: 'destructive',
      onPress: () => {
        // Gỡ token của máy này trước, khi phiên còn hiệu lực (giống Cài đặt › Đăng xuất).
        void pushDevice
          .release()
          .then(() => auth.signOut())
          .then(() => {
            ownerStore.clear();
            router.replace('/login');
          });
      },
    },
  ]);
}

/** Gói đã tạo ở bước 2 (để quay lại từ bước 3 thì sửa gói đó, không tạo thêm gói trùng). */
type SavedPackage = { id: string | null; name: string; price: string; duration: (typeof DURATIONS)[number] };

export function SetupScreen() {
  const [step, setStep] = useState<Step>(firstStep);
  const saved = useRef<SavedPackage | null>(null);
  const finish = () => router.replace('/share?from=setup');
  // Bước 1 (và bước 2 khi hồ sơ đã có trên server — không quay lại bước 1, slug đổi ở Cài đặt, luật 30 ngày BF-12) → thoát thiết lập.
  const back =
    step === 3
      ? () => setStep(2)
      : step === 2 && dataSource === 'mock'
        ? () => setStep(1)
        : leaveSetup;
  // Nút Back phần cứng làm đúng như nút quay lại trên màn hình.
  const backRef = useRef(back);
  backRef.current = back;
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      backRef.current();
      return true;
    });
    return () => sub.remove();
  }, []);
  if (step === 1) return <StepProfile onNext={() => setStep(2)} onBack={back} />;
  if (step === 2) return <StepPackage saved={saved} onNext={() => setStep(3)} onBack={back} />;
  return <StepBank onDone={finish} onBack={back} />;
}

/** Khung chung cho mỗi bước: eyebrow tiến trình → tiêu đề → một dòng giải thích → nội dung; nút ở thanh nổi. */
function StepFrame({
  step,
  title,
  intro,
  bar,
  back,
  topRight,
  children,
}: {
  step: Step;
  title: string;
  intro: string;
  bar: ReactNode;
  /** Nút quay lại (icon ở góc trái): bước trước, hoặc thoát thiết lập ở bước đầu. */
  back: () => void;
  /** Hành động chữ nhỏ ở góc phải (vd. "Để sau"). */
  topRight?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Screen
      back={back}
      {...(step === 1 || (step === 2 && dataSource !== 'mock') ? { backLabel: s.leaveA11y } : {})}
      topRight={topRight}
      eyebrow={s.progress(step)}
      title={title}
      subtitle={intro}
      headerExtra={
        <View
          style={styles.track}
          accessibilityRole="progressbar"
          accessibilityLabel={s.progress(step)}
          accessibilityValue={{ min: 0, max: 3, now: step }}
        >
          <View style={[styles.fill, { width: `${(step / 3) * 100}%` }]} />
        </View>
      }
      bottomBar={<BottomBar>{bar}</BottomBar>}
    >
      {children}
    </Screen>
  );
}

function StepProfile({ onNext, onBack }: { onNext: () => void; onBack: () => void }) {
  // Đăng nhập bằng Google → điền sẵn tên (ADR-018); thợ vẫn sửa được.
  const fullName = useAuth().user?.fullName ?? '';
  const [name, setName] = useState(fullName);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [slug, setSlug] = useState('');
  const [editingSlug, setEditingSlug] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [errors, setErrors] = useState<{ name?: string; slug?: string; terms?: string }>({});

  const effectiveSlug = editingSlug ? slug : suggestSlug(name);
  const slugState = useSlugStatus(effectiveSlug);
  const host = appUrl().replace(/^https?:\/\//, '');

  const next = async () => {
    const e: typeof errors = {};
    if (!name.trim()) e.name = s.displayNameRequired;
    if (slugState === 'taken') e.slug = s.slugTaken;
    else if (slugState !== 'ok' && slugState !== 'checking') e.slug = s.slugInvalid;
    if (!agreed) e.terms = s.termsRequired;
    setErrors(e);
    if (Object.keys(e).length > 0) return;
    setSaving(true);
    setSaveError(null);
    // RPC owner_complete_onboarding: lưu tên, slug, phiên bản điều khoản + thời điểm đồng ý.
    const r = await ownerStore.completeOnboarding({
      slug: effectiveSlug,
      displayName: name.trim(),
    });
    setSaving(false);
    if (r.ok) onNext();
    else if (r.error === 'SLUG_UNAVAILABLE') setErrors({ slug: s.slugTaken });
    else setSaveError(commonStrings.repoErrors[r.error]);
  };

  return (
    <StepFrame
      step={1}
      back={onBack}
      title={s.step1Title}
      intro={s.step1Intro}
      bar={
        <>
          {saveError ? <ErrorText>{saveError}</ErrorText> : null}
          <Button
            size="lg"
            label={commonStrings.next}
            onPress={() => void next()}
            loading={saving}
          />
        </>
      }
    >
      <Card>
        <TextField
          label={s.displayName}
          value={name}
          onChangeText={setName}
          placeholder={s.displayNamePlaceholder}
          error={errors.name ?? null}
        />
      </Card>
      <Card style={styles.preview}>
        <SectionHeader>{s.linkPreview}</SectionHeader>
        <Text style={styles.previewUrl} numberOfLines={1}>
          {host}/<Text style={styles.previewSlug}>{effectiveSlug || '…'}</Text>
        </Text>
        {slugState ? <SlugStatus state={slugState} /> : null}
        {!editingSlug ? (
          <Button
            compact
            variant="ghost"
            label={s.editSlug}
            onPress={() => {
              setSlug(effectiveSlug);
              setEditingSlug(true);
            }}
          />
        ) : null}
        {editingSlug ? (
          <TextField
            label={s.slug}
            value={slug}
            onChangeText={(t) => setSlug(t.toLowerCase())}
            autoCapitalize="none"
            autoCorrect={false}
            autoFocus
          />
        ) : null}
        {errors.slug && slugState !== 'ok' ? <ErrorText>{errors.slug}</ErrorText> : null}
      </Card>
      <Card>
        <Checkbox label={s.terms} checked={agreed} onChange={setAgreed} />
        {errors.terms ? <ErrorText>{errors.terms}</ErrorText> : null}
      </Card>
    </StepFrame>
  );
}

function SlugStatus({ state }: { state: SlugState }) {
  const text =
    state === 'ok'
      ? s.slugAvailable
      : state === 'taken'
        ? s.slugTaken
        : state === 'checking'
          ? s.slugChecking
          : s.slugInvalid;
  const tone = state === 'ok' ? styles.ok : state === 'taken' ? styles.bad : styles.neutral;
  return (
    <Text style={[styles.status, tone]} accessibilityLiveRegion="polite">
      {state === 'ok' ? '✓ ' : state === 'taken' ? '✕ ' : ''}
      {text}
    </Text>
  );
}

function StepPackage({
  saved,
  onNext,
  onBack,
}: {
  saved: MutableRefObject<SavedPackage | null>;
  onNext: () => void;
  onBack: () => void;
}) {
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [name, setName] = useState(saved.current?.name ?? '');
  const [price, setPrice] = useState(saved.current?.price ?? '');
  const [duration, setDuration] = useState<(typeof DURATIONS)[number]>(saved.current?.duration ?? '120');
  const [errors, setErrors] = useState<{ name?: string; price?: string }>({});
  const priceVnd = parsePositiveVnd(price);

  const next = async () => {
    const e: typeof errors = {};
    if (!name.trim()) e.name = s.packageNameRequired;
    if (priceVnd === null) e.price = s.priceInvalid;
    setErrors(e);
    if (Object.keys(e).length > 0 || priceVnd === null) return;
    setSaving(true);
    setSaveError(null);
    const input = { name: name.trim(), priceVnd, durationMin: Number(duration) };
    const prev = saved.current;
    // Quay lại từ bước 3: sửa gói vừa tạo thay vì tạo thêm gói trùng.
    const r = prev
      ? prev.id
        ? await ownerStore.savePackage({ id: prev.id, ...input, depositPercent: DEFAULT_DEPOSIT_PERCENT })
        : { ok: true as const }
      : await ownerStore.createFirstPackage(input);
    setSaving(false);
    if (!r.ok) {
      setSaveError(commonStrings.repoErrors[r.error]);
      return;
    }
    const id =
      prev?.id ??
      ownerStore
        .getState()
        .data?.packages.filter((p) => p.name === input.name && p.priceVnd === priceVnd).at(-1)?.id ??
      null;
    saved.current = { id, name, price, duration };
    onNext();
  };
  const nextButton = (
    <Button size="lg" label={commonStrings.next} onPress={() => void next()} loading={saving} />
  );

  return (
    <StepFrame
      step={2}
      back={onBack}
      title={s.step2Title}
      intro={s.step2Intro}
      bar={
        <>
          {saveError ? <ErrorText>{saveError}</ErrorText> : null}
          {nextButton}
        </>
      }
    >
      <Card>
        <TextField
          label={s.packageName}
          value={name}
          onChangeText={setName}
          placeholder={s.packageNamePlaceholder}
          error={errors.name ?? null}
        />
        <TextField
          label={s.price}
          value={price}
          onChangeText={(t) => {
            setPrice(formatMoneyInput(t));
            // Hết lỗi ngay khi giá trị hợp lệ.
            if (parsePositiveVnd(t) !== null) setErrors((e) => ({ ...(e.name ? { name: e.name } : {}) }));
          }}
          keyboardType="number-pad"
          placeholder={s.pricePlaceholder}
          error={errors.price ?? null}
          {...(priceVnd !== null
            ? {
                hint: s.pricePreview(
                  formatVnd(priceVnd),
                  formatVnd(computeDepositVnd(priceVnd, DEFAULT_DEPOSIT_PERCENT)),
                ),
              }
            : {})}
        />
        <Text style={styles.fieldLabel}>{s.duration}</Text>
        <Choice
          label={s.duration}
          value={duration}
          options={DURATIONS.map((d) => ({ value: d, label: formatDuration(Number(d)) }))}
          onChange={setDuration}
        />
      </Card>
      <Banner tone="info" text={s.defaultHours} />
    </StepFrame>
  );
}

function StepBank({ onDone, onBack }: { onDone: () => void; onBack: () => void }) {
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const { fields, submit } = useBankForm((v) => {
    void (async () => {
      setSaving(true);
      setSaveError(null);
      // owner_update_bank vẫn kiểm tra lần xác thực ≤ 10 phút (BR-12): vừa đăng nhập xong thì qua.
      const r = await ownerStore.updateBank(v);
      setSaving(false);
      if (r.ok) onDone();
      else
        setSaveError(
          r.error === 'REAUTH_REQUIRED' ? s.bankReauthLater : commonStrings.repoErrors[r.error],
        );
    })();
  });
  return (
    <StepFrame
      step={3}
      back={onBack}
      topRight={<TopBarAction label={s.later} onPress={onDone} />}
      title={s.step3Title}
      intro={s.step3Body}
      bar={
        <>
          {saveError ? <ErrorText>{saveError}</ErrorText> : null}
          <Button size="lg" label={s.finish} onPress={submit} loading={saving} />
        </>
      }
    >
      <Card>{fields}</Card>
      <Body muted>{s.laterNote}</Body>
    </StepFrame>
  );
}

const styles = StyleSheet.create({
  track: {
    height: 8,
    marginTop: spacing[2],
    borderRadius: radius.pill,
    backgroundColor: color.divider,
    overflow: 'hidden',
  },
  fill: { height: 8, borderRadius: radius.pill, backgroundColor: color.ink },
  preview: { gap: spacing[1] },
  previewUrl: { ...text.body, ...text.numeric, ...fonts.regular, color: color.neutral[600] },
  previewSlug: { ...fonts.bold, color: color.neutral[900] },
  status: { ...text.secondary },
  ok: { color: color.status.success.fg },
  bad: { color: color.status.danger.fg },
  neutral: { color: color.neutral[600] },
  fieldLabel: { ...text.chip, color: color.neutral[900] },
});
