// UI: M9 › Nhận cọc — BF-11. Bắt buộc xác thực lại trước khi đổi (BR-12), không được nới lỏng.
import { findBank, type BankAccountInput } from '@shotbook/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { auth, useAuth } from '@/data/auth';
import { ownerStore, useProfile } from '@/data/store';
import { EmailOtpFlow } from '@/features/auth/EmailOtpFlow';
import { GoogleButton, OrDivider } from '@/features/auth/GoogleButton';
import { authErrorText } from '@/features/auth/otp';
import { authStrings } from '@/features/auth/strings';
import { googleAuthEnabled } from '@/lib/env';
import { Banner } from '@/ui/Banner';
import { Button } from '@/ui/Button';
import { BottomBar } from '@/ui/BottomBar';
import { Card } from '@/ui/Card';
import { Screen } from '@/ui/Screen';
import { Body, ErrorText, Strong } from '@/ui/Text';
import { commonStrings } from '@/ui/strings';
import { useBankForm } from './BankForm';
import { bankStrings as s } from './bank-strings';

type Step = { kind: 'reauth' } | { kind: 'form' } | { kind: 'review'; value: BankAccountInput };

export function BankAccountScreen() {
  const profile = useProfile();
  const session = useAuth();
  const [step, setStep] = useState<Step>({ kind: 'reauth' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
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
      router.back();
      return;
    }
    if (r.error === 'REAUTH_REQUIRED') setStep({ kind: 'reauth' });
    setError(commonStrings.repoErrors[r.error]);
  };

  const bar =
    step.kind === 'form' ? (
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
      titleLong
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
          <Banner tone="info" text={authStrings.reauthBody} />
          {error ? <ErrorText>{error}</ErrorText> : null}
          <Card>
            {canUseGoogle ? (
              <>
                <GoogleButton onPress={() => void reauthWithGoogle()} loading={busy} />
                <OrDivider />
              </>
            ) : null}
            {user?.email ? (
              <EmailOtpFlow
                fixedEmail={user.email}
                expectUserId={user.id}
                onVerified={() => {
                  setError(null);
                  setStep({ kind: 'form' });
                }}
              />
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
            <Strong>{findBank(step.value.bin)?.shortName ?? step.value.bin}</Strong>
            <Body>{step.value.accountNo}</Body>
            <Body>{step.value.accountName}</Body>
          </Card>
          {error ? <ErrorText>{error}</ErrorText> : null}
        </>
      ) : null}
    </Screen>
  );
}
