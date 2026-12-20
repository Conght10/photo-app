import type { CustomerFailure } from '@/data/customer-types';
import type { DeletionPreview } from '@/data/customer-discovery-types';
import { discoveryStrings } from './discovery-strings';

const d = discoveryStrings.del;

/** Các dòng "điều sẽ xảy ra" của K10 khi xoá tài khoản; chỉ liệt kê mục có số > 0. */
export function deletionLines(p: DeletionPreview): string[] {
  const lines = [
    ...(p.upcoming.awaitingDeposit > 0 ? [d.awaiting(p.upcoming.awaitingDeposit)] : []),
    ...(p.upcoming.pendingConfirmation > 0 ? [d.pending(p.upcoming.pendingConfirmation)] : []),
    ...(p.savedCount > 0 ? [d.saved(p.savedCount)] : []),
    ...(p.reviewCount > 0 ? [d.reviews(p.reviewCount)] : []),
  ];
  return lines.length > 0 ? lines : [d.nothing];
}

/** Câu báo lỗi khi xoá; `ACTIVE_BOOKINGS` dùng câu cố định theo docs/25 K10. */
export const deletionErrorText = (f: Pick<CustomerFailure, 'error'>): string =>
  f.error === 'ACTIVE_BOOKINGS' ? d.blocked : d.failed;
