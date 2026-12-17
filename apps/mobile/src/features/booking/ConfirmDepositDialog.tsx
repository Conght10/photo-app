// UI: M6 — xác nhận cọc. 2 chạm: nút chính ở màn → nút chính trong hộp này. Cọc chỉ do thợ bấm tay xác nhận (ADR-006).
import { formatVnd } from '@shotbook/shared';
import { useEffect, useState } from 'react';
import { formatMoneyInput, parsePositiveVnd } from '@/lib/money-input';
import { ConfirmDialog } from '@/ui/ConfirmDialog';
import { MoneyField } from '@/ui/MoneyField';
import { bookingStrings as s } from './strings';

type Props = {
  visible: boolean;
  depositCode: string;
  defaultAmountVnd: number;
  onCancel: () => void;
  onConfirm: (amountVnd: number) => void;
  /** Đang ghi nhận: giữ hộp mở, nút chính quay vòng. */
  loading?: boolean;
};

export function ConfirmDepositDialog({
  visible,
  depositCode,
  defaultAmountVnd,
  onCancel,
  onConfirm,
  loading = false,
}: Props) {
  const [amountText, setAmountText] = useState(() => formatMoneyInput(String(defaultAmountVnd)));
  const [error, setError] = useState<string | null>(null);

  // Mỗi lần mở lại: về số cọc theo lịch, xoá lỗi cũ.
  useEffect(() => {
    if (!visible) return;
    setAmountText(formatMoneyInput(String(defaultAmountVnd)));
    setError(null);
  }, [visible, defaultAmountVnd]);

  const amount = parsePositiveVnd(amountText);

  const confirm = () => {
    if (amount === null) {
      setError(s.depositAmountError);
      return;
    }
    setError(null);
    onConfirm(amount);
  };

  return (
    <ConfirmDialog
      visible={visible}
      title={s.depositTitle}
      body={s.depositBody(depositCode)}
      confirmLabel={amount === null ? s.depositConfirmNoAmount : s.depositConfirm(formatVnd(amount))}
      cancelLabel={s.depositNotYet}
      onConfirm={confirm}
      onCancel={onCancel}
      loading={loading}
    >
      <MoneyField
        label={s.depositAmount}
        value={amountText}
        onChangeValue={(formatted) => {
          setAmountText(formatted);
          setError(null);
        }}
        error={error}
      />
    </ConfirmDialog>
  );
}
