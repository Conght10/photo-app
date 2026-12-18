// UI: M9 › Nhận cọc — BF-11. Bắt buộc xác thực lại trước khi đổi (BR-12), không được nới lỏng.
import { findBank, type BankAccountInput } from '@shotbook/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ownerStore, useProfile } from '@/data/store';
import { useReauth } from '@/features/auth/use-reauth';
import { Banner } from '@/ui/Banner';
import { BottomBar } from '@/ui/BottomBar';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Screen } from '@/ui/Screen';
import { commonStrings } from '@/ui/strings';
import { ErrorText, SectionHeader } from '@/ui/Text';
import { useToast } from '@/ui/Toast';
import { spacing, text } from '@/ui/tokens';
import { useBankForm } from './BankForm';
import { bankStrings as s } from './bank-strings';

/**
 * reauth.retry = giá trị đang chờ lưu khi server báo REAUTH_REQUIRED (quá 10 phút kể từ lần xác nhận trước):
 * xác nhận lại xong thì gọi lại đúng lần lưu đó, không bắt nhập lại.
 */
type Step =
  | { kind: 'reauth'; retry?: BankAccountInput }
  | { kind: 'form' }
  | { kind: 'review'; value: BankAccountInput };

export function BankAccountScreen() {
  const profile = useProfile();
  const [step, setStep] = useState<Step>({ kind: 'reauth' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();
  const form = useBankForm((value) => setStep({ kind: 'review', value }));
  const current = profile.bank ? findBank(profile.bank.bin) : undefined;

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
    if (r.error === 'REAUTH_REQUIRED') {
      reauth.reset();
      setStep({ kind: 'reauth', retry: value });
      setError(commonStrings.repoErrors.REAUTH_REQUIRED);
      return;
    }
    setError(commonStrings.repoErrors[r.error]);
  };

  const reauth = useReauth({
    mailTo: s.reauthMailTo,
    onVerified: () => {
      setError(null);
      if (step.kind === 'reauth' && step.retry) {
        const value = step.retry;
        setStep({ kind: 'review', value });
        void save(value);
      } else setStep({ kind: 'form' });
    },
  });

  const bar =
    step.kind === 'reauth' ? (
      reauth.bar
    ) : step.kind === 'form' ? (
      <BottomBar>
        <Button size="lg" label={s.review} onPress={form.submit} />
      </BottomBar>
    ) : (
      <BottomBar>
        <Button size="lg" label={s.save} loading={busy} onPress={() => void save(step.value)} />
      </BottomBar>
    );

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
          {reauth.card}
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
