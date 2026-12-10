// UI: M1 — giới thiệu & đăng ký → (Google | email) → mã 6 số. docs/19: một việc mỗi màn.
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { auth } from '@/data/auth';
import { homeRoute } from '@/data/session';
import { googleAuthEnabled } from '@/lib/env';
import { Button } from '@/ui/Button';
import { OtpInput } from '@/ui/OtpInput';
import { Screen } from '@/ui/Screen';
import { Body, ErrorText, Title } from '@/ui/Text';
import { TextField } from '@/ui/TextField';
import { color, fontSize, fonts, minTouch } from '@/ui/tokens';
import { GoogleButton, OrDivider } from './GoogleButton';
import { IntroScreen } from './IntroScreen';
import { authErrorText } from './otp';
import { authStrings as s } from './strings';
import { formatCooldown, useEmailOtp } from './use-email-otp';

type Mode = 'signUp' | 'signIn';

export function LoginScreen() {
  const [mode, setMode] = useState<Mode | null>(null);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);

  // Cùng một luồng cho đăng ký/đăng nhập (thông điệp trung tính); đi đâu tiếp do hồ sơ trên server quyết định.
  const goHome = async () => {
    const route = await homeRoute(mode ?? 'signIn');
    if (route) router.replace(route);
    else setRouteError(s.loadFailed);
  };
  const otp = useEmailOtp({ onVerified: () => void goHome(), autoSubmit: true });

  const google = async () => {
    setGoogleBusy(true);
    setRouteError(null);
    const r = await auth.signInWithGoogle();
    setGoogleBusy(false);
    if (r.ok) await goHome();
    else setRouteError(authErrorText(r.error));
  };

  if (!mode)
    return <IntroScreen onSignUp={() => setMode('signUp')} onSignIn={() => setMode('signIn')} />;

  if (!otp.sent) {
    const signUp = mode === 'signUp';
    return (
      <Screen backdrop>
        <BackLink onPress={() => setMode(null)} />
        <Title>{signUp ? s.signUpTitle : s.signInTitle}</Title>
        <Body muted>{signUp ? s.signUpBody : s.signInBody}</Body>
        {googleAuthEnabled ? (
          <>
            <GoogleButton onPress={() => void google()} loading={googleBusy} />
            <OrDivider />
          </>
        ) : null}
        {routeError ? <ErrorText>{routeError}</ErrorText> : null}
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
          autoFocus={!googleAuthEnabled}
          error={otp.error}
        />
        <Button label={s.sendCode} onPress={otp.send} loading={otp.busy} />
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
      {routeError ? <ErrorText>{routeError}</ErrorText> : null}
      <Button label={s.verify} onPress={() => otp.verify()} loading={otp.busy} />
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
