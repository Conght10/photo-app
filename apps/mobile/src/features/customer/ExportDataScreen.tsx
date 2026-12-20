// UI: K10 › Tải dữ liệu của tôi. Xuất 1 lần / 24 giờ (BR-12: cần xác nhận lại ≤ 10 phút); tệp gửi qua email.
import { useState } from 'react';
import { customerRepo } from '@/data/customer-repository';
import { useReauth } from '@/features/auth/use-reauth';
import { Banner } from '@/ui/Banner';
import { BottomBar } from '@/ui/BottomBar';
import { Button } from '@/ui/Button';
import { Screen } from '@/ui/Screen';
import { useToast } from '@/ui/Toast';
import { discoveryStrings } from './discovery-strings';
import { exportErrorText } from './export-view';

const s = discoveryStrings.data;

export function ExportDataScreen() {
  const toast = useToast();
  const [step, setStep] = useState<'ask' | 'reauth'>('ask');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async () => {
    setBusy(true);
    setError(null);
    const r = await customerRepo().exportMyData();
    setBusy(false);
    if (r.ok) {
      toast.show(r.value.truncated ? s.exportTruncated : s.exportSent);
      setStep('ask');
      return;
    }
    if (r.error === 'REAUTH_REQUIRED') {
      reauth.reset();
      setStep('reauth');
      return;
    }
    setError(exportErrorText(r));
  };

  const reauth = useReauth({
    mailTo: discoveryStrings.del.reauthMail,
    onVerified: () => {
      setStep('ask');
      void run();
    },
  });

  return (
    <Screen
      back
      eyebrow={discoveryStrings.del.eyebrow}
      title={s.exportTitle}
      bottomBar={
        step === 'reauth' ? (
          reauth.bar
        ) : (
          <BottomBar>
            <Button
              size="lg"
              label={s.exportAction}
              loading={busy}
              onPress={() => void run()}
            />
          </BottomBar>
        )
      }
    >
      <Banner tone="info" text={step === 'reauth' ? s.exportReauth : s.exportBody} />
      {error ? <Banner tone="danger" text={error} /> : null}
      {step === 'reauth' ? reauth.card : null}
    </Screen>
  );
}
