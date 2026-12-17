import { formatMoneyInput, parsePositiveVnd } from '@/lib/money-input';
import { commonStrings } from './strings';
import { TextField } from './TextField';

/**
 * Ô nhập tiền (docs/20 §2.9): bàn phím số, tự nhóm nghìn "1.500.000", hậu tố ₫, chữ số tabular.
 * `value` là chuỗi ĐÃ định dạng; `onChangeValue(formatted, vnd)` trả thêm số VND nguyên dương (hoặc null nếu trống/không hợp lệ).
 * Gợi ý dưới ô (`hint`) cho thợ thấy khách sẽ thấy gì; lỗi (`error`) thay thế gợi ý.
 */
export function MoneyField({
  label,
  value,
  onChangeValue,
  hint,
  error,
  disabled,
  placeholder,
}: {
  label: string;
  value: string;
  onChangeValue: (formatted: string, vnd: number | null) => void;
  hint?: string;
  error?: string | null;
  disabled?: boolean;
  placeholder?: string;
}) {
  return (
    <TextField
      label={label}
      value={value}
      onChangeText={(t) => {
        const formatted = formatMoneyInput(t);
        onChangeValue(formatted, parsePositiveVnd(formatted));
      }}
      keyboardType="number-pad"
      numeric
      suffix={commonStrings.moneySuffix}
      error={error ?? null}
      {...(hint !== undefined ? { hint } : {})}
      {...(disabled !== undefined ? { disabled } : {})}
      {...(placeholder !== undefined ? { placeholder } : {})}
    />
  );
}
