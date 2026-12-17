// UI: M9 › Nhận cọc — BF-11. Bắt buộc xác thực lại trước khi đổi (BR-12), không được nới lỏng.
import { findBank, type BankAccountInput } from '@shotbook/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { auth, useAuth } from '@/data/auth';
import { ownerStore, useProfile } from '@/data/store';
import { GoogleButton, OrDivider } from '@/features/auth/GoogleButton';
import { authErrorText } from '@/features/auth/otp';
import { authStrings } from '@/features/auth/strings';
import { formatCooldown, useEmailOtp } from '@/features/auth/use-email-otp';
import { googleAuthEnabled } from '@/lib/env';
import { Banner } from '@/ui/Banner';
import { Button } from '@/ui/Button';
import { BottomBar } from '@/ui/BottomBar';
import { Card } from '@/ui/Card';
import { OtpInput } from '@/ui/OtpInput';
import { Screen } from '@/ui/Screen';
import { Body, ErrorText, SectionHeader } from '@/ui/Text';
import { useToast } from '@/ui/Toast';
import { commonStrings } from '@/ui/strings';
import { StyleSheet, Text, View } from 'react-native';
import { spacing, text } from '@/ui/tokens';
import { useBankForm } from './BankForm';
import { bankStrings as s } from './bank-strings';

type Step = { kind: 'reauth' } | { kind: 'form' } | { kind: 'review'; value: BankAccountInput };

export function BankAccountScreen() {
  const profile = useProfile();
  const session = useAuth();
  const [step, setStep] = useState<Step>({ kind: 'reauth' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();
  const otp = useEmailOtp({
    fixedEmail: session.user?.email ?? undefined,
    expectUserId: session.user?.id,
    onVerified: () => {
      setError(null);
      setStep({ kind: 'form' });
    },
  });
  const form = useBankForm((value) => setStep({ kind: 'review', value }));
  const current = profile.bank ? findBank(profile.bank.bin) : undefined;
  const user = session.user;
  const canUseGoogle = googleAuthEnabled && (user?.providers.includes('google') ?? false);

  const reauthWithGoogle = async () => {
    if (!user) return;
    setBusy(true);
    const r = await auth.signInWithGoogle({ expectUserId: user.id });
    setBusy(false);
    if (r.ok) setStep({ kind: 'form' });
    else if (r.error === 'WRONG_ACCOUNT') router.replace('/login');
    else setError(authErrorText(r.error));
  };

  const save = async (value: BankAccountInput) => {
    setBusy(true);
    setError(null);
    // RPC owner_update_bank: server tự kiểm tra lần xác thực ≤ 10 phút (amr), gửi thông báo + audit.
    const r = await ownerStore.updateBank(value);
    setBusy(false);
    if (r.ok) {
      toast.show(s.saved);
      router.back();
      return;
    }
    if (r.error === 'REAUTH_REQUIRED') setStep({ kind: 'reauth' });
    setError(commonStrings.repoErrors[r.error]);
  };

  const bar =
    step.kind === 'reauth' ? (
      user?.email ? (
        <BottomBar>
          {otp.sent ? (
            <Button size="lg" label={authStrings.verify} loading={otp.busy} onPress={() => otp.verify()} />
          ) : (
            <Button size="lg" label={authStrings.sendCode} loading={otp.busy} onPress={otp.send} />
          )}
        </BottomBar>
      ) : undefined
    ) : step.kind === 'form' ? (
      <BottomBar>
        <Button size="lg" label={s.review} onPress={form.submit} />
      </BottomBar>
    ) : step.kind === 'review' ? (
      <BottomBar>
        <Button size="lg" label={s.save} loading={busy} onPress={() => void save(step.value)} />
      </BottomBar>
    ) : undefined;

  return (
    <Screen
      eyebrow={commonStrings.tabs.settings}
      title={s.bankTitle}
      {...(profile.bank && current
        ? {
            subtitle: s.bankCurrent(
              current.shortName,
              profile.bank.accountLast4,
              profile.bank.accountName,
            ),
          }
        : {})}
      back={step.kind === 'review' ? () => setStep({ kind: 'form' }) : true}
      bottomBar={bar}
    >
      {step.kind === 'reauth' ? (
        <>
          <Banner tone="info" text={s.reauthBody} />
          {error ? <ErrorText>{error}</ErrorText> : null}
          <Card>
            {canUseGoogle ? (
              <>
                <GoogleButton onPress={() => void reauthWithGoogle()} loading={busy} />
                <OrDivider />
              </>
            ) : null}
            {user?.email ? (
              otp.sent ? (
                <>
                  <Body muted>{authStrings.codeSentTo(otp.email)}</Body>
                  <OtpInput
                    label={authStrings.code}
                    value={otp.code}
                    onChange={otp.setCode}
                    invalid={!!otp.error}
                  />
                  {otp.error ? <ErrorText>{otp.error}</ErrorText> : null}
                  <Button
                    label={
                      otp.cooldown > 0
                        ? authStrings.resendIn(formatCooldown(otp.cooldown))
                        : authStrings.resend
                    }
                    variant="ghost"
                    disabled={otp.cooldown > 0}
                    onPress={otp.resend}
                  />
                </>
              ) : (
                <>
                  <Body>{s.reauthMailTo(user.email)}</Body>
                  {otp.error ? <ErrorText>{otp.error}</ErrorText> : null}
                </>
              )
            ) : null}
          </Card>
        </>
      ) : null}

      {step.kind === 'form' ? <Card>{form.fields}</Card> : null}

      {step.kind === 'review' ? (
        <>
          {/* BR-12: cảnh báo mất tiền cọc luôn nổi bật, đặt trên thông tin sẽ lưu */}
          <Banner tone="danger" text={s.reviewBody} />
          <Card>
            <SectionHeader>{s.reviewCard}</SectionHeader>
            <ReviewRow label={s.bank} value={findBank(step.value.bin)?.shortName ?? step.value.bin} />
            <ReviewRow label={s.accountNo} value={step.value.accountNo} numeric />
            <ReviewRow label={s.accountName} value={step.value.accountName} />
          </Card>
          {error ? <ErrorText>{error}</ErrorText> : null}
        </>
      ) : null}
    </Screen>
  );
}

function ReviewRow({ label, value, numeric = false }: { label: string; value: string; numeric?: boolean }) {
  return (
    <View style={styles.reviewRow}>
      <Text style={text.caption}>{label}</Text>
      <Text style={[text.rowPrimary, numeric && text.numeric]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  reviewRow: { gap: spacing[1] },
});
