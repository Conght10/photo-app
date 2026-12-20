// UI: K10 › Xoá tài khoản (khách). Xem trước hậu quả → chọn giữ/xoá đánh giá → xác nhận lại (BR-12) → hộp xác nhận cuối.
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useReauth } from '@/features/auth/use-reauth';
import { customerRepo } from '@/data/customer-repository';
import { Banner } from '@/ui/Banner';
import { BottomBar } from '@/ui/BottomBar';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Choice } from '@/ui/Choice';
import { ConfirmDialog } from '@/ui/ConfirmDialog';
import { QueryView } from '@/ui/QueryView';
import { Screen } from '@/ui/Screen';
import { useToast } from '@/ui/Toast';
import { color, spacing, text } from '@/ui/tokens';
import { deletionErrorText, deletionLines } from './deletion-view';
import { discoveryStrings } from './discovery-strings';
import { leaveCustomerSession } from './leave-customer-session';
import { useCustomerQuery } from './use-customer-query';

const d = discoveryStrings.del;
type Keep = 'keep' | 'drop';

export function CustomerDeleteScreen() {
  const toast = useToast();
  const preview = useCustomerQuery(() => customerRepo().getDeletionPreview(), []);
  const [keep, setKeep] = useState<Keep>('keep');
  const [step, setStep] = useState<'review' | 'reauth'>('review');
  const [final, setFinal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [blocked, setBlocked] = useState(false);

  const reauth = useReauth({
    mailTo: d.reauthMail,
    onVerified: () => {
      setError(null);
      setStep('review');
      setFinal(true);
    },
  });

  const remove = async () => {
    setBusy(true);
    setError(null);
    const r = await customerRepo().requestAccountDeletion(keep === 'keep');
    setBusy(false);
    setFinal(false);
    if (r.ok) {
      await leaveCustomerSession();
      toast.show(d.done);
      router.replace('/account');
      return;
    }
    if (r.error === 'REAUTH_REQUIRED') {
      reauth.reset();
      setStep('reauth');
      return;
    }
    if (r.error === 'ACTIVE_BOOKINGS') setBlocked(true);
    setError(deletionErrorText(r));
  };

  const state =
    preview.status === 'success'
      ? ({ status: 'success', data: preview.data } as const)
      : preview.status === 'error'
        ? ({ status: 'error' } as const)
        : ({ status: 'loading' } as const);

  return (
    <Screen
      back
      eyebrow={d.eyebrow}
      title={d.title}
      bottomBar={
        step === 'reauth' ? (
          reauth.bar
        ) : preview.status === 'success' ? (
          <BottomBar>
            <Button
              size="lg"
              variant="danger"
              label={d.action}
              disabled={preview.data.blockedByActiveBookings || blocked}
              onPress={() => setFinal(true)}
            />
          </BottomBar>
        ) : undefined
      }
    >
      <QueryView state={state} onRetry={preview.reload}>
        {(p) => (
          <>
            {p.blockedByActiveBookings || blocked ? (
              <Banner tone="warning" text={d.blocked} />
            ) : null}
            {p.isOwner ? <Banner tone="info" text={d.ownerNote} /> : null}
            {error && !blocked ? <Banner tone="danger" text={error} /> : null}
            {step === 'reauth' ? (
              <>
                <Banner tone="info" text={d.reauthBody} />
                {reauth.card}
              </>
            ) : (
              <>
                <Card>
                  <Text style={text.cardTitle}>{d.summaryTitle}</Text>
                  <View style={styles.lines}>
                    {deletionLines(p).map((line) => (
                      <Text key={line} style={[text.body, styles.muted]}>
                        {line}
                      </Text>
                    ))}
                  </View>
                </Card>
                <Choice<Keep>
                  label={d.keepLabel}
                  value={keep}
                  onChange={setKeep}
                  options={[
                    { value: 'keep', label: d.keepReviews },
                    { value: 'drop', label: d.dropReviews },
                  ]}
                />
              </>
            )}
          </>
        )}
      </QueryView>
      <ConfirmDialog
        visible={final}
        title={d.dialogTitle}
        body={d.dialogBody}
        confirmLabel={d.confirm}
        cancelLabel={d.cancel}
        tone="danger"
        loading={busy}
        onConfirm={() => void remove()}
        onCancel={() => setFinal(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  lines: { gap: spacing[2] },
  muted: { color: color.neutral[600] },
});
