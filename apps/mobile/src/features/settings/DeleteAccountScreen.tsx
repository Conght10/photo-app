// UI: M9 › Xoá tài khoản — BF-13. Gõ XOA + xác nhận lại đây là bạn (BR-12) + hộp xác nhận cuối.
import { countUpcomingBookings, isDeleteConfirmed } from '@shotbook/shared';
import { useState } from 'react';
import { ownerStore, useBookings } from '@/data/store';
import { useReauth } from '@/features/auth/use-reauth';
import { Banner } from '@/ui/Banner';
import { BottomBar } from '@/ui/BottomBar';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { ConfirmDialog } from '@/ui/ConfirmDialog';
import { Screen } from '@/ui/Screen';
import { commonStrings } from '@/ui/strings';
import { ErrorText } from '@/ui/Text';
import { TextField } from '@/ui/TextField';
import { accountStrings as s } from './account-strings';
import { leaveSession } from './sign-out';

type Step = 'type' | 'reauth';

export function DeleteAccountScreen({ nowMs = Date.now() }: { nowMs?: number }) {
  const bookings = useBookings();
  const upcoming = bookings.status === 'success' ? countUpcomingBookings(bookings.data, nowMs) : 0;
  const [step, setStep] = useState<Step>('type');
  const [word, setWord] = useState('');
  const [wordError, setWordError] = useState(false);
  const [final, setFinal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const remove = async () => {
    setBusy(true);
    setError(null);
    // RPC owner_request_account_deletion: server tự kiểm lần xác nhận gần nhất ≤ 10 phút (BR-12).
    const r = await ownerStore.requestAccountDeletion();
    setBusy(false);
    setFinal(false);
    if (r.ok) {
      await leaveSession();
      return;
    }
    if (r.error === 'REAUTH_REQUIRED') {
      reauth.reset();
      setStep('reauth');
    }
    setError(commonStrings.repoErrors[r.error]);
  };

  const reauth = useReauth({
    mailTo: s.reauthMailTo,
    onVerified: () => {
      setError(null);
      setFinal(true);
    },
  });

  const next = () => {
    if (!isDeleteConfirmed(word)) {
      setWordError(true);
      return;
    }
    setWordError(false);
    setStep('reauth');
  };

  return (
    <Screen
      back
      eyebrow={commonStrings.tabs.settings}
      title={s.deleteTitle}
      bottomBar={
        step === 'type' ? (
          <BottomBar>
            <Button size="lg" label={s.next} disabled={!isDeleteConfirmed(word)} onPress={next} />
          </BottomBar>
        ) : (
          reauth.bar
        )
      }
    >
      <Banner tone="danger" text={s.deleteWarn} />
      {upcoming > 0 ? <Banner tone="warning" text={s.upcoming(upcoming)} /> : null}
      {error ? <ErrorText>{error}</ErrorText> : null}
      {step === 'type' ? (
        <Card>
          <TextField
            label={s.typeLabel}
            value={word}
            onChangeText={(t) => {
              setWord(t);
              setWordError(false);
            }}
            autoCapitalize="characters"
            autoCorrect={false}
            hint={s.typeHint}
            error={wordError ? s.typeWrong : null}
          />
        </Card>
      ) : (
        <>
          <Banner tone="info" text={s.reauthBody} />
          {reauth.card}
        </>
      )}
      <ConfirmDialog
        visible={final}
        title={s.finalTitle}
        body={s.finalBody}
        confirmLabel={s.finalYes}
        cancelLabel={s.finalKeep}
        tone="danger"
        loading={busy}
        onConfirm={() => void remove()}
        onCancel={() => setFinal(false)}
      />
    </Screen>
  );
}
