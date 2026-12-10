import type { OwnerBooking } from './booking-model';

/** Lịch giữ sắp hết hạn trong khoảng này được đẩy lên "Cần xử lý". */
export const EXPIRING_SOON_MS = 2 * 60 * 60 * 1000;

export type NeedsActionReason = 'claimed' | 'pending' | 'expiring' | 'unfinished';

export type NeedsActionItem = { booking: OwnerBooking; reason: NeedsActionReason };

const PRIORITY: Record<NeedsActionReason, number> = {
  claimed: 0,
  pending: 1,
  expiring: 2,
  unfinished: 3,
};

/**
 * Danh sách "Cần xử lý" ở M3 — nguồn sự thật, không phụ thuộc push (docs/05 §5).
 * Thứ tự: khách báo đã chuyển → chờ duyệt → giữ chỗ sắp hết hạn → buổi đã qua chưa hoàn thành.
 */
export function computeNeedsAction(
  bookings: readonly OwnerBooking[],
  nowMs: number,
): NeedsActionItem[] {
  const items: NeedsActionItem[] = [];
  for (const booking of bookings) {
    const reason = reasonFor(booking, nowMs);
    if (reason) items.push({ booking, reason });
  }
  return items.sort(
    (a, b) =>
      PRIORITY[a.reason] - PRIORITY[b.reason] ||
      Date.parse(a.booking.startsAt) - Date.parse(b.booking.startsAt),
  );
}

function reasonFor(b: OwnerBooking, nowMs: number): NeedsActionReason | null {
  switch (b.status) {
    case 'awaiting_deposit': {
      if (b.claimedPaidAt) return 'claimed';
      if (!b.holdExpiresAt) return null;
      const left = Date.parse(b.holdExpiresAt) - nowMs;
      return left > 0 && left <= EXPIRING_SOON_MS ? 'expiring' : null;
    }
    case 'pending_confirmation':
      return 'pending';
    case 'confirmed':
      return Date.parse(b.endsAt) <= nowMs ? 'unfinished' : null;
    default:
      return null;
  }
}

/** Buổi chụp "Tiếp theo" (điểm nhấn E2 ở M3): buổi đã xác nhận sớm nhất chưa kết thúc, không nằm trong "Cần xử lý". */
export function pickNextUp(
  bookings: readonly OwnerBooking[],
  nowMs: number,
  exclude: ReadonlySet<string>,
): OwnerBooking | null {
  let best: OwnerBooking | null = null;
  for (const b of bookings) {
    if (b.status !== 'confirmed' || exclude.has(b.id) || Date.parse(b.endsAt) <= nowMs) continue;
    if (!best || Date.parse(b.startsAt) < Date.parse(best.startsAt)) best = b;
  }
  return best;
}
