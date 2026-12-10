// UI: M9 › Nhận cọc — BF-11. Bắt buộc xác thực lại trước khi đổi (BR-12), không được nới lỏng.
import { findBank, type BankAccountInput } from '@shotbook/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { EmailOtpFlow } from '@/features/auth/EmailOtpFlow';
import { authStrings } from '@/features/auth/strings';
import { mockStore, useProfile } from '@/mocks/store';
import { Banner } from '@/ui/Banner';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Screen } from '@/ui/Screen';
import { Body, Strong, Title } from '@/ui/Text';
import { commonStrings } from '@/ui/strings';
import { BankForm } from './BankForm';
import { settingsStrings as s } from './strings';

const MOCK_EMAIL = 'ban@example.com';

type Step = { kind: 'reauth' } | { kind: 'form' } | { kind: 'review'; value: BankAccountInput };

export function BankAccountScreen() {
  const profile = useProfile();
  const [step, setStep] = useState<Step>({ kind: 'reauth' });
  const current = profile.bank ? findBank(profile.bank.bin) : undefined;

  return (
    <Screen>
      <Title>{s.bankTitle}</Title>
      {profile.bank && current ? (
        <Body muted>
          {s.bankCurrent(current.shortName, profile.bank.accountLast4, profile.bank.accountName)}
        </Body>
      ) : null}

      {step.kind === 'reauth' ? (
        <>
          <Banner tone="info" text={authStrings.reauthBody} />
          <EmailOtpFlow fixedEmail={MOCK_EMAIL} onVerified={() => setStep({ kind: 'form' })} />
        </>
      ) : null}

      {step.kind === 'form' ? (
        <BankForm submitLabel={s.review} onSubmit={(value) => setStep({ kind: 'review', value })} />
      ) : null}

      {step.kind === 'review' ? (
        <>
          <Card>
            <Strong>{findBank(step.value.bin)?.shortName ?? step.value.bin}</Strong>
            <Body>{step.value.accountNo}</Body>
            <Body>{step.value.accountName}</Body>
          </Card>
          <Banner tone="danger" text={s.reviewBody} />
          <Button
            label={s.save}
            onPress={() => {
              // Thật: RPC owner_update_bank (kiểm tra amr ≤ 10 phút ở server) + email thông báo + audit.
              mockStore.updateProfile({
                bank: {
                  bin: step.value.bin,
                  accountLast4: step.value.accountNo.slice(-4),
                  accountName: step.value.accountName,
                },
                bankChangedAt: new Date().toISOString(),
              });
              router.back();
            }}
          />
          <Button
            label={commonStrings.back}
            variant="secondary"
            onPress={() => setStep({ kind: 'form' })}
          />
        </>
      ) : null}
    </Screen>
  );
}
