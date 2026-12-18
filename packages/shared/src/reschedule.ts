import { MAX_DAYS_AHEAD } from './slots';
import { isOccupying, type BookingStatus } from './booking-status';

const DAY_MS = 24 * 3600 * 1000;

/** BF-07: dời được khi lịch còn đang chiếm giờ (chờ cọc, chờ duyệt, đã xác nhận). */
export function canReschedule(status: BookingStatus): boolean {
  return isOccupying(status);
}

export type RescheduleCheck =
  | { ok: true; startsAt: string; endsAt: string }
  | { ok: false; reason: 'UNCHANGED' | 'PAST' | 'TOO_FAR' };

/**
 * BF-07: giờ mới giữ nguyên thời lượng. Khớp owner_reschedule_booking: không quá 180 ngày tới;
 * thợ được dời sang giờ ngoài giờ rảnh, nhưng không dời về quá khứ.
 */
export function checkReschedule(
  booking: { startsAt: string; endsAt: string },
  newStartMs: number,
  nowMs: number,
): RescheduleCheck {
  const startMs = Date.parse(booking.startsAt);
  const durationMs = Date.parse(booking.endsAt) - startMs;
  if (newStartMs === startMs) return { ok: false, reason: 'UNCHANGED' };
  if (newStartMs < nowMs) return { ok: false, reason: 'PAST' };
  if (newStartMs > nowMs + MAX_DAYS_AHEAD * DAY_MS) return { ok: false, reason: 'TOO_FAR' };
  return {
    ok: true,
    startsAt: new Date(newStartMs).toISOString(),
    endsAt: new Date(newStartMs + durationMs).toISOString(),
  };
}
