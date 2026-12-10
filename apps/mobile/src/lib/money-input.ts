import { MAX_PRICE_VND } from '@shotbook/shared';

/** Đọc số tiền người dùng gõ ("1.500.000 ₫") → số nguyên dương VND, hoặc null nếu không hợp lệ. */
export function parsePositiveVnd(text: string): number | null {
  const digits = text.replace(/[.,\s₫]/g, '');
  if (!/^\d{1,10}$/.test(digits)) return null;
  const n = Number(digits);
  return n > 0 && n <= MAX_PRICE_VND ? n : null;
}
