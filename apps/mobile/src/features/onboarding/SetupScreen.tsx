// UI: M2 — thiết lập lần đầu (3 bước)
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { BankForm } from '@/features/settings/BankForm';
import { parsePositiveVnd } from '@/lib/money-input';
import { mockTakenSlugs } from '@/mocks/data';
import { mockStore, useProfile } from '@/mocks/store';
import { Button } from '@/ui/Button';
import { Checkbox } from '@/ui/Checkbox';
import { Choice } from '@/ui/Choice';
import { Screen } from '@/ui/Screen';
import { Body, ErrorText, Title } from '@/ui/Text';
import { TextField } from '@/ui/TextField';
import { commonStrings } from '@/ui/strings';
import { color, radius } from '@/ui/tokens';
import { checkSlug, suggestSlug } from './slug';
import { onboardingStrings as s } from './strings';

const DURATIONS = ['60', '90', '120', '180'] as const;

export function SetupScreen() {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const finish = () => router.replace('/share');

  return (
    <Screen>
      <Body muted>{s.progress(step)}</Body>
      <View
        style={styles.track}
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 0, max: 3, now: step }}
      >
        <View style={[styles.fill, { width: `${(step / 3) * 100}%` }]} />
      </View>
      {step === 1 ? <StepProfile onNext={() => setStep(2)} /> : null}
      {step === 2 ? <StepPackage onNext={() => setStep(3)} onBack={() => setStep(1)} /> : null}
      {step === 3 ? (
        <>
          <Title>{s.step3Title}</Title>
          <Body muted>{s.step3Body}</Body>
          <BankForm
            submitLabel={s.finish}
            onSubmit={(v) => {
              // Lần đầu (onboarding) không cần xác thực lại: phiên đăng nhập vừa tạo (BR-12 áp dụng khi ĐỔI).
              mockStore.updateProfile({
                bank: {
                  bin: v.bin,
                  accountLast4: v.accountNo.slice(-4),
                  accountName: v.accountName,
                },
              });
              finish();
            }}
          />
          <Button label={s.later} variant="ghost" onPress={finish} />
        </>
      ) : null}
    </Screen>
  );
}

function StepProfile({ onNext }: { onNext: () => void }) {
  const profile = useProfile();
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [errors, setErrors] = useState<{ name?: string; slug?: string; terms?: string }>({});

  const effectiveSlug = slugTouched ? slug : suggestSlug(name);
  const slugState = effectiveSlug ? checkSlug(effectiveSlug, mockTakenSlugs) : 'invalid';

  const next = () => {
    const e: typeof errors = {};
    if (!name.trim()) e.name = s.displayNameRequired;
    if (slugState === 'invalid') e.slug = s.slugInvalid;
    if (slugState === 'taken') e.slug = s.slugTaken;
    if (!agreed) e.terms = s.termsRequired;
    setErrors(e);
    if (Object.keys(e).length > 0) return;
    mockStore.updateProfile({ displayName: name.trim(), slug: effectiveSlug });
    onNext();
  };

  return (
    <>
      <Title>{s.step1Title}</Title>
      <TextField
        label={s.displayName}
        value={name}
        onChangeText={setName}
        error={errors.name ?? null}
      />
      <TextField
        label={s.slug}
        value={effectiveSlug}
        onChangeText={(t) => {
          setSlugTouched(true);
          setSlug(t.toLowerCase());
        }}
        autoCapitalize="none"
        autoCorrect={false}
        hint={s.slugHint(`${profile.appUrl.replace(/^https?:\/\//, '')}/${effectiveSlug}`)}
        error={errors.slug ?? (effectiveSlug && slugState === 'taken' ? s.slugTaken : null)}
      />
      <Checkbox label={s.terms} checked={agreed} onChange={setAgreed} />
      {errors.terms ? <ErrorText>{errors.terms}</ErrorText> : null}
      <Button label={commonStrings.next} onPress={next} />
    </>
  );
}

function StepPackage({ onNext, onBack }: { onNext: () => void; onBack: () => void }) {
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [duration, setDuration] = useState<(typeof DURATIONS)[number]>('120');
  const [errors, setErrors] = useState<{ name?: string; price?: string }>({});

  const next = () => {
    const e: typeof errors = {};
    if (!name.trim()) e.name = s.packageNameRequired;
    if (parsePositiveVnd(price) === null) e.price = s.priceInvalid;
    setErrors(e);
    if (Object.keys(e).length === 0) onNext();
  };

  return (
    <>
      <Title>{s.step2Title}</Title>
      <TextField
        label={s.packageName}
        value={name}
        onChangeText={setName}
        error={errors.name ?? null}
      />
      <TextField
        label={s.price}
        value={price}
        onChangeText={setPrice}
        keyboardType="number-pad"
        error={errors.price ?? null}
      />
      <Body muted>{s.duration}</Body>
      <Choice
        label={s.duration}
        value={duration}
        options={DURATIONS.map((d) => ({ value: d, label: s.durationOption(Number(d)) }))}
        onChange={setDuration}
      />
      <Body muted>{s.defaultHours}</Body>
      <Button label={commonStrings.next} onPress={next} />
      <Button label={commonStrings.back} variant="ghost" onPress={onBack} />
    </>
  );
}

const styles = StyleSheet.create({
  track: {
    height: 6,
    borderRadius: radius.pill,
    backgroundColor: color.neutral[100],
    overflow: 'hidden',
  },
  fill: { height: 6, backgroundColor: color.primary },
});
