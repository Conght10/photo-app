// UI: M6 — xác nhận cọc 2 bước. Cọc chỉ được xác nhận bởi thợ bấm tay (ADR-006).
import { formatVnd } from '@shotbook/shared';
import { useState } from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import { parsePositiveVnd } from '@/lib/money-input';
import { Button } from '@/ui/Button';
import { GlassSurface } from '@/ui/GlassSurface';
import { Body, Strong } from '@/ui/Text';
import { TextField } from '@/ui/TextField';
import { color, radius, spacing } from '@/ui/tokens';
import { bookingStrings as s } from './strings';

type Props = {
  visible: boolean;
  depositCode: string;
  defaultAmountVnd: number;
  onCancel: () => void;
  onConfirm: (amountVnd: number) => void;
};

export function ConfirmDepositDialog({
  visible,
  depositCode,
  defaultAmountVnd,
  onCancel,
  onConfirm,
}: Props) {
  const [step, setStep] = useState<'ask' | 'review'>('ask');
  const [amountText, setAmountText] = useState(String(defaultAmountVnd));
  const [error, setError] = useState<string | null>(null);

  const close = () => {
    setStep('ask');
    setError(null);
    onCancel();
  };

  const goReview = () => {
    if (parsePositiveVnd(amountText) === null) {
      setError(s.depositAmountError);
      return;
    }
    setError(null);
    setStep('review');
  };

  const amount = parsePositiveVnd(amountText) ?? 0;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={close}>
      <View style={styles.backdrop}>
        {/* Kính chỉ ở viền sheet; phần chứa số tiền là khối trắng đặc (ADR-016). */}
        <GlassSurface style={styles.glass} radius={radius.glass}>
          <View style={styles.sheet} accessibilityViewIsModal>
            {step === 'ask' ? (
              <>
                <Strong>{s.depositQuestion(depositCode)}</Strong>
                <TextField
                  label={s.depositAmount}
                  value={amountText}
                  onChangeText={setAmountText}
                  keyboardType="number-pad"
                  error={error}
                  hint={formatVnd(amount)}
                />
                <Button label={s.depositConfirm} onPress={goReview} />
                <Button label={s.depositNotYet} variant="secondary" onPress={close} />
              </>
            ) : (
              <>
                <Body>{s.depositReview(formatVnd(amount))}</Body>
                <Button
                  label={s.depositConfirm}
                  onPress={() => {
                    setStep('ask');
                    onConfirm(amount);
                  }}
                />
                <Button
                  label={s.depositNotYet}
                  variant="secondary"
                  onPress={() => setStep('ask')}
                />
              </>
            )}
          </View>
        </GlassSurface>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(20,20,20,0.35)' },
  glass: { margin: spacing[2], marginBottom: spacing[6], padding: spacing[2] },
  sheet: {
    gap: spacing[3],
    padding: spacing[4],
    backgroundColor: color.surface,
    borderRadius: radius.glass - spacing[2],
  },
});
