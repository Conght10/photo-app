// UI: M1 — giới thiệu → email → mã 6 số. docs/19: một việc mỗi màn, nút chính ở chân màn giới thiệu.
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button } from '@/ui/Button';
import { BellIcon, LinkIcon, QrIcon } from '@/ui/icons';
import { OtpInput } from '@/ui/OtpInput';
import { Screen } from '@/ui/Screen';
import { Body, ErrorText, Title } from '@/ui/Text';
import { TextField } from '@/ui/TextField';
import { color, fontSize, fonts, spacing } from '@/ui/tokens';
import { IntroPreview } from './IntroPreview';
import { authStrings as s } from './strings';
import { formatCooldown, useEmailOtp } from './use-email-otp';

const FEATURE_ICON = { link: LinkIcon, qr: QrIcon, bell: BellIcon } as const;

export function LoginScreen() {
  const [started, setStarted] = useState(false);
  // Bản xem thử: sau khi xác thực luôn vào thiết lập lần đầu (M2). Khi nối Supabase: hồ sơ đủ → /today.
  const otp = useEmailOtp({ onVerified: () => router.replace('/setup'), autoSubmit: true });

  if (!started) return <Intro onStart={() => setStarted(true)} />;

  if (!otp.sent)
    return (
      <Screen backdrop>
        <BackLink onPress={() => setStarted(false)} />
        <Title>{s.emailTitle}</Title>
        <Body muted>{s.emailBody}</Body>
        <TextField
          label={s.email}
          value={otp.email}
          onChangeText={otp.setEmail}
          onSubmitEditing={otp.send}
          placeholder={s.emailPlaceholder}
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          textContentType="emailAddress"
          returnKeyType="send"
          autoFocus
          error={otp.error}
        />
        <Button label={s.sendCode} onPress={otp.send} />
        <Body muted>{s.startNote}</Body>
      </Screen>
    );

  return (
    <Screen backdrop>
      <BackLink label={s.changeEmail} onPress={otp.changeEmail} />
      <Title>{s.codeTitle}</Title>
      <Body muted>{s.codeSentTo(otp.email)}</Body>
      <OtpInput
        label={s.code}
        value={otp.code}
        onChange={otp.setCode}
        invalid={!!otp.error}
        autoFocus
      />
      {otp.error ? <ErrorText>{otp.error}</ErrorText> : null}
      <Button label={s.verify} onPress={() => otp.verify()} />
      <Button
        label={otp.cooldown > 0 ? s.resendIn(formatCooldown(otp.cooldown)) : s.resend}
        variant="ghost"
        disabled={otp.cooldown > 0}
        onPress={otp.resend}
      />
      <Body muted>{s.checkSpam}</Body>
    </Screen>
  );
}

function Intro({ onStart }: { onStart: () => void }) {
  return (
    <Screen
      backdrop
      footer={
        <>
          <Button label={s.start} onPress={onStart} />
          <Text style={styles.footNote}>{s.startNote}</Text>
        </>
      }
    >
      <View style={styles.brand}>
        <View style={styles.mark} aria-hidden>
          <Text style={styles.markText}>S</Text>
        </View>
        <Text style={styles.brandName}>{s.appName}</Text>
      </View>
      <Text accessibilityRole="header" style={styles.hero}>
        {s.heroTitle}
      </Text>
      <Text style={styles.heroBody}>{s.heroBody}</Text>
      <IntroPreview />
      <View style={styles.features}>
        {s.features.map((f) => {
          const Icon = FEATURE_ICON[f.key];
          return (
            <View key={f.key} style={styles.feature}>
              <View style={styles.featureIcon}>
                <Icon color={color.neutral[900]} size={20} />
              </View>
              <View style={styles.featureTexts}>
                <Text style={styles.featureTitle}>{f.title}</Text>
                <Text style={styles.featureBody}>{f.body}</Text>
              </View>
            </View>
          );
        })}
      </View>
    </Screen>
  );
}

function BackLink({ label = s.back, onPress }: { label?: string; onPress: () => void }) {
  return <Button compact variant="ghost" label={`‹ ${label}`} onPress={onPress} />;
}

const styles = StyleSheet.create({
  brand: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], marginTop: spacing[2] },
  mark: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.primary,
  },
  markText: { ...fonts.display, fontSize: fontSize.base, color: color.white },
  brandName: { ...fonts.semibold, fontSize: fontSize.base, color: color.neutral[900] },
  hero: {
    ...fonts.display,
    marginTop: spacing[6],
    fontSize: 34,
    lineHeight: 42,
    color: color.neutral[900],
  },
  heroBody: {
    ...fonts.regular,
    fontSize: fontSize.base,
    lineHeight: 24,
    color: color.neutral[600],
  },
  features: { gap: spacing[4], marginTop: spacing[2] },
  feature: { flexDirection: 'row', gap: spacing[3], alignItems: 'flex-start' },
  featureIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: color.neutral[200],
  },
  featureTexts: { flex: 1, gap: 2 },
  featureTitle: { ...fonts.semibold, fontSize: fontSize.base, color: color.neutral[900] },
  featureBody: {
    ...fonts.regular,
    fontSize: fontSize.sm,
    lineHeight: 20,
    color: color.neutral[600],
  },
  footNote: {
    ...fonts.regular,
    textAlign: 'center',
    fontSize: fontSize.xs,
    color: color.neutral[600],
  },
});
