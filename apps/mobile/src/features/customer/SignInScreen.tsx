// UI: K4 — đăng nhập khách (T4, 2 bước): email/Google → mã 6 số. Xong → tạo hồ sơ khách → về `returnTo`.
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { auth } from '@/data/auth';
import { customerMe } from '@/data/customer-me-store';
import { authErrorText } from '@/features/auth/otp';
import { GoogleButton, OrDivider } from '@/features/auth/GoogleButton';
import { formatCooldown, useEmailOtp } from '@/features/auth/use-email-otp';
import { authStrings } from '@/features/auth/strings';
import { CUSTOMER_TERMS_VERSION } from '@/lib/customer-constants';
import { googleAuthEnabled } from '@/lib/env';
import { safeReturnTo, type SignInReason } from '@/lib/sign-in-gate';
import { BottomBar } from '@/ui/BottomBar';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { OtpInput } from '@/ui/OtpInput';
import { Screen } from '@/ui/Screen';
import { Body, ErrorText } from '@/ui/Text';
import { TextField } from '@/ui/TextField';
import { color, spacing, text } from '@/ui/tokens';
import { customerScreenStrings } from './strings';

const s = customerScreenStrings.signIn;

export function SignInScreen({ reason, returnTo }: { reason: SignInReason; returnTo: string }) {
  const [busy, setBusy] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);

  // Hồ sơ khách tạo ở đây (idempotent): tên lấy từ Google nếu có; SĐT nhập ở K3 (D17).
  const finish = async () => {
    const user = auth.getState().user;
    setBusy(true);
    const r = await customerMe.ensure({
      displayName: user?.fullName ?? s.defaultName,
      phone: null,
      termsVersion: CUSTOMER_TERMS_VERSION,
    });
    setBusy(false);
    if (r.ok) router.replace(safeReturnTo(returnTo));
    else setRouteError(s.profileFailed);
  };
  const otp = useEmailOtp({ onVerified: () => void finish(), autoSubmit: true });
  // Đã có phiên (vd. tài khoản thợ lần đầu sang chế độ khách): chỉ cần tạo hồ sơ khách, không nhập lại mã.
  const [alreadySignedIn] = useState(() => auth.getState().status === 'signedIn');

  const google = async () => {
    setBusy(true);
    setRouteError(null);
    const r = await auth.signInWithGoogle();
    setBusy(false);
    if (r.ok) await finish();
    else setRouteError(authErrorText(r.error));
  };

  if (alreadySignedIn) {
    return (
      <Screen
        back
        bottomBar={
          <BottomBar>
            <Button size="lg" label={s.continue} onPress={() => void finish()} loading={busy} />
          </BottomBar>
        }
      >
        <Header
          eyebrow={s.step(1)}
          title={s.titles[reason]}
          body={s.continueAs(auth.getState().user?.email ?? '')}
        />
        {routeError ? <ErrorText>{routeError}</ErrorText> : null}
        <Text style={styles.terms}>{s.terms}</Text>
      </Screen>
    );
  }

  if (!otp.sent) {
    return (
      <Screen
        back
        bottomBar={
          <BottomBar>
            <Button size="lg" label={authStrings.sendCode} onPress={otp.send} loading={otp.busy} />
          </BottomBar>
        }
      >
        <Header eyebrow={s.step(1)} title={s.titles[reason]} body={s.noPassword} />
        <Card>
          {googleAuthEnabled ? (
            <>
              <GoogleButton onPress={() => void google()} loading={busy} />
              <OrDivider />
            </>
          ) : null}
          <TextField
            label={authStrings.email}
            value={otp.email}
            onChangeText={otp.setEmail}
            onSubmitEditing={otp.send}
            placeholder={authStrings.emailPlaceholder}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            textContentType="emailAddress"
            returnKeyType="send"
            error={otp.error}
          />
          {routeError ? <ErrorText>{routeError}</ErrorText> : null}
        </Card>
        <Text style={styles.terms}>{authStrings.sharedAccountNote}</Text>
        <Text style={styles.terms}>{s.terms}</Text>
      </Screen>
    );
  }

  return (
    <Screen
      back={otp.changeEmail}
      backLabel={authStrings.changeEmail}
      bottomBar={
        <BottomBar>
          <Button
            size="lg"
            label={authStrings.verify}
            onPress={() => otp.verify()}
            loading={otp.busy || busy}
          />
        </BottomBar>
      }
    >
      <Header eyebrow={s.step(2)} title={s.codeTitle} body={s.sentTo(otp.email)} />
      <Card>
        <OtpInput
          label={authStrings.code}
          value={otp.code}
          onChange={otp.setCode}
          invalid={!!otp.error}
          autoFocus
        />
        {otp.error ? <ErrorText>{otp.error}</ErrorText> : null}
        {routeError ? <ErrorText>{routeError}</ErrorText> : null}
      </Card>
      <Button
        label={
          otp.cooldown > 0 ? authStrings.resendIn(formatCooldown(otp.cooldown)) : authStrings.resend
        }
        variant="ghost"
        compact
        disabled={otp.cooldown > 0}
        onPress={otp.resend}
      />
      <Body muted>{s.spam}</Body>
    </Screen>
  );
}

function Header({ eyebrow, title, body }: { eyebrow: string; title: string; body: string }) {
  return (
    <View style={styles.header}>
      <Text style={text.eyebrow}>{eyebrow}</Text>
      <Text accessibilityRole="header" style={text.titlePushed}>
        {title}
      </Text>
      <Text style={styles.body}>{body}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { gap: spacing[2] },
  body: { ...text.body, color: color.neutral[600] },
  terms: { ...text.caption, color: color.neutral[600] },
});
