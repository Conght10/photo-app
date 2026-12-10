// UI: M2 — thiết lập lần đầu (3 bước). docs/19: nút chính ở chân màn (vùng ngón cái), xem trước kết quả ngay.
import { computeDepositVnd, formatVnd } from '@shotbook/shared';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useAuth } from '@/data/auth';
import { ownerStore } from '@/data/store';
import { useBankForm } from '@/features/settings/BankForm';
import { formatDuration } from '@/lib/datetime';
import { appUrl, dataSource } from '@/lib/env';
import { parsePositiveVnd } from '@/lib/money-input';
import { Banner } from '@/ui/Banner';
import { Button } from '@/ui/Button';
import { Checkbox } from '@/ui/Checkbox';
import { Choice } from '@/ui/Choice';
import { Screen } from '@/ui/Screen';
import { Body, ErrorText, Title } from '@/ui/Text';
import { TextField } from '@/ui/TextField';
import { commonStrings } from '@/ui/strings';
import { color, fontSize, fonts, radius, spacing } from '@/ui/tokens';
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

export function SetupScreen() {
  const [step, setStep] = useState<Step>(firstStep);
  const finish = () => router.replace('/share');
  if (step === 1) return <StepProfile onNext={() => setStep(2)} />;
  // Hồ sơ đã tạo trên server thì không quay lại bước 1 (slug đổi ở Cài đặt, có luật 30 ngày — BF-12).
  const back = dataSource === 'mock' ? () => setStep(1) : undefined;
  if (step === 2) return <StepPackage onNext={() => setStep(3)} onBack={back} />;
  return <StepBank onDone={finish} />;
}

/** Khung chung cho mỗi bước: tiến trình → tiêu đề → một dòng giải thích → nội dung; nút ở chân. */
function StepFrame({
  step,
  title,
  intro,
  footer,
  children,
}: {
  step: Step;
  title: string;
  intro: string;
  footer: ReactNode;
  children: ReactNode;
}) {
  return (
    <Screen footer={footer}>
      <View style={styles.progressRow}>
        <Text style={styles.progressText}>{s.progress(step)}</Text>
        <View
          style={styles.track}
          accessibilityRole="progressbar"
          accessibilityLabel={s.progress(step)}
          accessibilityValue={{ min: 0, max: 3, now: step }}
        >
          <View style={[styles.fill, { width: `${(step / 3) * 100}%` }]} />
        </View>
      </View>
      <Title>{title}</Title>
      <Body muted>{intro}</Body>
      {children}
    </Screen>
  );
}

function StepProfile({ onNext }: { onNext: () => void }) {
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
      title={s.step1Title}
      intro={s.step1Intro}
      footer={
        <>
          {saveError ? <ErrorText>{saveError}</ErrorText> : null}
          <Button label={commonStrings.next} onPress={() => void next()} loading={saving} />
        </>
      }
    >
      <TextField
        label={s.displayName}
        value={name}
        onChangeText={setName}
        placeholder={s.displayNamePlaceholder}
        error={errors.name ?? null}
      />
      <View style={styles.preview}>
        <Text style={styles.previewLabel}>{s.linkPreview}</Text>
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
      </View>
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
      <Checkbox label={s.terms} checked={agreed} onChange={setAgreed} />
      {errors.terms ? <ErrorText>{errors.terms}</ErrorText> : null}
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

function StepPackage({ onNext, onBack }: { onNext: () => void; onBack: (() => void) | undefined }) {
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [duration, setDuration] = useState<(typeof DURATIONS)[number]>('120');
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
    const r = await ownerStore.createFirstPackage({
      name: name.trim(),
      priceVnd,
      durationMin: Number(duration),
    });
    setSaving(false);
    if (r.ok) onNext();
    else setSaveError(commonStrings.repoErrors[r.error]);
  };
  const nextButton = (
    <Button label={commonStrings.next} onPress={() => void next()} loading={saving} />
  );

  return (
    <StepFrame
      step={2}
      title={s.step2Title}
      intro={s.step2Intro}
      footer={
        <>
          {saveError ? <ErrorText>{saveError}</ErrorText> : null}
          {onBack ? (
            <View style={styles.footerRow}>
              <View style={styles.footerBack}>
                <Button label={commonStrings.back} variant="secondary" onPress={onBack} />
              </View>
              <View style={styles.footerNext}>{nextButton}</View>
            </View>
          ) : (
            nextButton
          )}
        </>
      }
    >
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
        onChangeText={setPrice}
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
      <Banner tone="info" text={s.defaultHours} />
    </StepFrame>
  );
}

function StepBank({ onDone }: { onDone: () => void }) {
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
      title={s.step3Title}
      intro={s.step3Body}
      footer={
        <>
          {saveError ? <ErrorText>{saveError}</ErrorText> : null}
          <Button label={s.finish} onPress={submit} loading={saving} />
          <Button label={s.later} variant="ghost" onPress={onDone} />
        </>
      }
    >
      {fields}
      <Body muted>{s.laterNote}</Body>
    </StepFrame>
  );
}

const styles = StyleSheet.create({
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[3] },
  progressText: {
    ...fonts.semibold,
    fontSize: fontSize.xs,
    color: color.neutral[600],
    fontVariant: ['tabular-nums'],
  },
  track: {
    flex: 1,
    height: 4,
    borderRadius: radius.pill,
    backgroundColor: color.neutral[200],
    overflow: 'hidden',
  },
  fill: { height: 4, backgroundColor: color.primary },
  preview: {
    gap: spacing[1],
    padding: spacing[4],
    paddingBottom: spacing[2],
    borderRadius: radius.card,
    backgroundColor: color.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: color.neutral[200],
  },
  previewLabel: {
    ...fonts.bold,
    fontSize: fontSize.xs,
    color: color.neutral[600],
    textTransform: 'uppercase',
  },
  previewUrl: { ...fonts.regular, fontSize: fontSize.base, color: color.neutral[600] },
  previewSlug: { ...fonts.semibold, color: color.neutral[900] },
  status: { ...fonts.medium, fontSize: fontSize.sm },
  ok: { color: color.successFg },
  bad: { color: color.dangerFg },
  neutral: { color: color.neutral[600] },
  fieldLabel: { ...fonts.semibold, color: color.neutral[800], fontSize: fontSize.sm },
  footerRow: { flexDirection: 'row', gap: spacing[2] },
  footerBack: { flex: 1 },
  footerNext: { flex: 2 },
});
