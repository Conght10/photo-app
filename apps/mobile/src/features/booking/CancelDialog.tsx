// UI: BF-08 — huỷ/từ chối lịch. Đã nhận tiền thì bắt buộc chọn hoàn toàn bộ / một phần / không hoàn.
// Shotbook chỉ ghi sổ số tiền hoàn; thợ tự chuyển tiền ngoài app.
import { formatVnd, resolveRefund, type CancelReason, type RefundChoice } from '@shotbook/shared';
import { useEffect, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { Choice } from '@/ui/Choice';
import { ConfirmDialog } from '@/ui/ConfirmDialog';
import { MoneyField } from '@/ui/MoneyField';
import { color, text } from '@/ui/tokens';
import { parsePositiveVnd } from '@/lib/money-input';
import { cancelStrings as c } from './cancel-strings';
import { bookingStrings as s } from './strings';

export type CancelResult = { reason: CancelReason; refundVnd: number };

type Props = {
  visible: boolean;
  kind: 'cancel' | 'reject';
  /** Số tiền đã nhận ròng (đã trừ hoàn trước đó). 0 = không cần chọn hoàn tiền. */
  paidVnd: number;
  loading?: boolean;
  onCancel: () => void;
  onConfirm: (result: CancelResult) => void;
};

const REASON_OPTIONS = (['client', 'busy', 'other'] as const).map((value) => ({
  value,
  label: c.reasons[value],
}));
const REFUND_OPTIONS = (['full', 'partial', 'none'] as const).map((value) => ({
  value,
  label: c.refundChoices[value],
}));

export function CancelDialog({ visible, kind, paidVnd, loading = false, onCancel, onConfirm }: Props) {
  const [reason, setReason] = useState<CancelReason | null>(null);
  const [choice, setChoice] = useState<RefundChoice | null>(null);
  const [partialText, setPartialText] = useState('');
  const [showError, setShowError] = useState(false);

  // Mỗi lần mở lại: xoá lựa chọn cũ để không huỷ nhầm theo lựa chọn của lịch trước.
  useEffect(() => {
    if (!visible) return;
    setReason(null);
    setChoice(null);
    setPartialText('');
    setShowError(false);
  }, [visible]);

  const paid = formatVnd(paidVnd);
  const check = resolveRefund(choice, paidVnd, parsePositiveVnd(partialText));
  const refundError = showError && !check.ok ? check.reason : null;
  const refundErrorText =
    refundError === null ? null : refundError === 'AMOUNT_TOO_HIGH' ? c.errors.AMOUNT_TOO_HIGH(paid) : c.errors[refundError];

  const submit = () => {
    if (reason === null || !check.ok) {
      setShowError(true);
      return;
    }
    onConfirm({ reason, refundVnd: check.refundVnd });
  };

  const isCancel = kind === 'cancel';
  const body =
    paidVnd > 0 ? c.paidBody(paid) : isCancel ? s.cancelConfirmBody : s.rejectConfirmBody;
  const record =
    choice !== null && check.ok && paidVnd > 0
      ? check.refundVnd > 0
        ? c.willRecord(formatVnd(check.refundVnd))
        : c.willRecordNone
      : null;

  return (
    <ConfirmDialog
      visible={visible}
      title={isCancel ? s.cancelConfirmTitle : s.rejectConfirmTitle}
      body={body}
      confirmLabel={isCancel ? s.cancelConfirmYes : s.rejectConfirmYes}
      cancelLabel={s.keep}
      tone="danger"
      loading={loading}
      confirmDisabled={reason === null}
      onConfirm={submit}
      onCancel={onCancel}
    >
      <Choice label={c.reasonLabel} options={REASON_OPTIONS} value={reason} onChange={setReason} />
      {paidVnd > 0 ? (
        <>
          <Choice
            label={c.refundLabel}
            options={REFUND_OPTIONS}
            value={choice}
            onChange={(v) => {
              setChoice(v);
              setShowError(false);
            }}
          />
          {choice === 'partial' ? (
            <MoneyField
              label={c.partialLabel}
              value={partialText}
              hint={c.partialHint(paid)}
              error={refundErrorText}
              onChangeValue={(formatted) => {
                setPartialText(formatted);
                setShowError(false);
              }}
            />
          ) : null}
          {choice !== 'partial' && refundErrorText ? (
            <Text style={styles.error}>{refundErrorText}</Text>
          ) : null}
          {record ? <Text style={styles.record}>{record}</Text> : null}
        </>
      ) : null}
    </ConfirmDialog>
  );
}

const styles = StyleSheet.create({
  error: { ...text.secondary, color: color.status.danger.fg },
  record: { ...text.secondary },
});
