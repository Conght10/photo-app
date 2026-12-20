import type { CustomerFailure } from '@/data/customer-types';
import { retryHours } from './discover-filters';
import { discoveryStrings } from './discovery-strings';

const s = discoveryStrings.data;

/** Lỗi xuất dữ liệu: quá 1 lần/24 giờ → báo số giờ còn lại; chưa nối server (P6c) → câu riêng. */
export function exportErrorText(f: CustomerFailure): string {
  if (f.error === 'RATE_LIMITED') return s.exportLimited(retryHours(f));
  if (f.error === 'NOT_IMPLEMENTED') return s.exportNotReady;
  return s.exportFailed;
}
