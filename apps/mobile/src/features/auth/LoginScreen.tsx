// UI: M1 — giới thiệu & đăng ký → (Google | email) → mã 6 số. docs/19: một việc mỗi màn.
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { auth } from '@/data/auth';
import { homeRoute } from '@/data/session';
import { customerModeEnabled, googleAuthEnabled } from '@/lib/env';
import { BottomBar } from '@/ui/BottomBar';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { OtpInput } from '@/ui/OtpInput';
import { Screen } from '@/ui/Screen';
import { ErrorText } from '@/ui/Text';
import { TextField } from '@/ui/TextField';
import { color, fonts, minTouch, spacing, text } from '@/ui/tokens';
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
    if (route) {
      // Bỏ K0 khỏi stack (K0 đẩy M1 bằng push): đã đăng nhập thì Back không lùi về màn chọn chế độ.
      if (router.canDismiss()) router.dismissAll();
      router.replace(route);
    } else setRouteError(s.loadFailed);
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
      <Screen
        safeTop
        back={() => setMode(null)}
        bottomBar={
          <BottomBar>
            <Button size="lg" label={s.sendCode} onPress={otp.send} loading={otp.busy} />
          </BottomBar>
        }
      >
        <AuthHeader
          title={signUp ? s.signUpTitle : s.signInTitle}
          body={signUp ? s.signUpBody : s.signInBody}
        />
        <Card>
          {googleAuthEnabled ? (
            <>
              <GoogleButton onPress={() => void google()} loading={googleBusy} />
              <OrDivider />
            </>
          ) : null}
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
          {routeError ? <ErrorText>{routeError}</ErrorText> : null}
        </Card>
        {customerModeEnabled ? <Text style={styles.spam}>{s.sharedAccountNote}</Text> : null}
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
    <Screen
      safeTop
      back={otp.changeEmail}
      backLabel={s.changeEmail}
      bottomBar={
        <BottomBar>
          <Button size="lg" label={s.verify} onPress={() => otp.verify()} loading={otp.busy} />
        </BottomBar>
      }
    >
      <AuthHeader title={s.codeTitle} body={s.codeSentTo(otp.email)} />
      <Card>
        <OtpInput
          label={s.code}
          value={otp.code}
          onChange={otp.setCode}
          invalid={!!otp.error}
          autoFocus
        />
        {otp.error ? <ErrorText>{otp.error}</ErrorText> : null}
        {routeError ? <ErrorText>{routeError}</ErrorText> : null}
      </Card>
      <Button
        label={otp.cooldown > 0 ? s.resendIn(formatCooldown(otp.cooldown)) : s.resend}
        variant="ghost"
        compact
        disabled={otp.cooldown > 0}
        onPress={otp.resend}
      />
      <Text style={styles.spam}>{s.checkSpam}</Text>
    </Screen>
  );
}

/** Header của các bước đăng nhập: eyebrow (tên app) → tiêu đề → mô tả mờ (Screen không đặt được dưới nút quay lại). */
function AuthHeader({ title, body }: { title: string; body: string }) {
  return (
    <View style={styles.header}>
      <Text style={text.eyebrow}>{s.appName}</Text>
      <Text accessibilityRole="header" style={text.displayLong}>
        {title}
      </Text>
      <Text style={styles.headerBody}>{body}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { gap: spacing[2] },
  headerBody: { ...text.body, color: color.neutral[600] },
  spam: { ...text.caption },
  switchRow: { minHeight: minTouch, alignItems: 'center', justifyContent: 'center' },
  switchMuted: { ...text.bodyMuted },
  switchLink: { ...fonts.bold, color: color.link },
});
