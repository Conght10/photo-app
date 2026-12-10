// UI: M1 — giới thiệu & đăng ký → email → mã 6 số. docs/19: một việc mỗi màn.
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { Button } from '@/ui/Button';
import { OtpInput } from '@/ui/OtpInput';
import { Screen } from '@/ui/Screen';
import { Body, ErrorText, Title } from '@/ui/Text';
import { TextField } from '@/ui/TextField';
import { color, fontSize, fonts, minTouch } from '@/ui/tokens';
import { IntroScreen } from './IntroScreen';
import { authStrings as s } from './strings';
import { formatCooldown, useEmailOtp } from './use-email-otp';

type Mode = 'signUp' | 'signIn';

export function LoginScreen() {
  const [mode, setMode] = useState<Mode | null>(null);
  // Bản xem thử: đăng ký → thiết lập (M2), đăng nhập → Hôm nay. Khi nối Supabase quyết định theo
  // hồ sơ đã thiết lập hay chưa — không theo nút đã bấm (cùng một luồng OTP, thông điệp trung tính).
  const otp = useEmailOtp({
    onVerified: () => router.replace(mode === 'signIn' ? '/today' : '/setup'),
    autoSubmit: true,
  });

  if (!mode)
    return <IntroScreen onSignUp={() => setMode('signUp')} onSignIn={() => setMode('signIn')} />;

  if (!otp.sent) {
    const signUp = mode === 'signUp';
    return (
      <Screen backdrop>
        <BackLink onPress={() => setMode(null)} />
        <Title>{signUp ? s.signUpTitle : s.signInTitle}</Title>
        <Body muted>{signUp ? s.signUpBody : s.signInBody}</Body>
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
        <Pressable
          accessibilityRole="button"
          onPress={() => setMode(signUp ? 'signIn' : 'signUp')}
          style={styles.switchRow}
        >
          <Text style={styles.switchMuted}>
            {signUp ? s.haveAccount : s.noAccount}{' '}
            <Text style={styles.switchLink}>{signUp ? s.signIn : s.createAccount}</Text>
          </Text>
        </Pressable>
      </Screen>
    );
  }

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

function BackLink({ label = s.back, onPress }: { label?: string; onPress: () => void }) {
  return <Button compact variant="ghost" label={`‹ ${label}`} onPress={onPress} />;
}

const styles = StyleSheet.create({
  switchRow: { minHeight: minTouch, alignItems: 'center', justifyContent: 'center' },
  switchMuted: { ...fonts.regular, fontSize: fontSize.sm, color: color.neutral[600] },
  switchLink: { ...fonts.semibold, color: color.link },
});
