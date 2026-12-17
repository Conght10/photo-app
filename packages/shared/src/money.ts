import { AppError } from './errors';

/** Giá tối đa một gói (khớp check constraint ở DB). */
export const MAX_PRICE_VND = 1_000_000_000;

function assertVnd(value: number, field: string): void {
  if (!Number.isSafeInteger(value) || value < 0 || value > MAX_PRICE_VND) {
    throw new AppError(
      'VALIDATION',
      `${field} must be an integer VND between 0 and ${MAX_PRICE_VND}`,
    );
  }
}

/**
 * BR-01: tiền cọc = tổng × % , làm tròn LÊN nghìn đồng, không vượt tổng.
 * Dùng số nguyên để tránh sai số dấu phẩy động. Phải khớp hàm SQL tương ứng.
 */
export function computeDepositVnd(totalVnd: number, depositPercent: number): number {
  assertVnd(totalVnd, 'totalVnd');
  if (!Number.isInteger(depositPercent) || depositPercent < 0 || depositPercent > 100) {
    throw new AppError('VALIDATION', 'depositPercent must be an integer between 0 and 100');
  }
  const raw = totalVnd * depositPercent; // = deposit × 100, luôn là số nguyên an toàn
  const unit = 100 * 1000;
  const roundedUpThousands = Math.floor((raw + unit - 1) / unit) * 1000;
  return Math.min(totalVnd, roundedUpThousands);
}

/** 1500000 → "1.500.000 ₫" (định dạng cố định, không phụ thuộc ICU của máy). */
export function formatVnd(amountVnd: number): string {
  if (!Number.isSafeInteger(amountVnd)) {
    throw new AppError('VALIDATION', 'amountVnd must be a safe integer');
  }
  const sign = amountVnd < 0 ? '-' : '';
  const digits = Math.abs(amountVnd).toString();
  const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${sign}${grouped} ₫`;
}

/**
 * Giá gói chụp hợp lệ: số nguyên VND, **> 0** (chủ repo chốt: gói 0 ₫ bị chặn ở mọi nơi) và ≤ MAX_PRICE_VND.
 * Dùng chung cho bước thiết lập 2, màn Gói chụp và nhập tay ở "Tạo lịch". (DB vẫn cho 0 — check 0..1e9 — nên chặn ở app.)
 */
export function isValidPackagePriceVnd(value: number): boolean {
  return Number.isSafeInteger(value) && value > 0 && value <= MAX_PRICE_VND;
}
