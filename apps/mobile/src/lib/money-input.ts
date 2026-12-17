import { isValidPackagePriceVnd } from '@shotbook/shared';

/** Định dạng khi gõ: giữ chữ số, nhóm nghìn bằng dấu chấm ("1500000" → "1.500.000"). */
export function formatMoneyInput(text: string): string {
  const digits = text.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 10);
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/** Đọc số tiền người dùng gõ ("1.500.000 ₫") → số nguyên dương VND, hoặc null nếu không hợp lệ. */
export function parsePositiveVnd(text: string): number | null {
  const digits = text.replace(/[.,\s₫]/g, '');
  if (!/^\d{1,10}$/.test(digits)) return null;
  const n = Number(digits);
  return isValidPackagePriceVnd(n) ? n : null;
}
