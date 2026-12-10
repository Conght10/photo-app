import { isOccupying, type LocalDate } from '@shotbook/shared';
import type { OwnerBooking } from './booking-model';
import { toLocalDate } from './datetime';

export type TodaySummary = { sessionsToday: number; collectedThisMonthVnd: number };

/** Số buổi chụp hôm nay (đang chiếm giờ) và tiền đã thu của các buổi trong tháng — số thật từ dữ liệu, không ước tính. */
export function summarizeToday(bookings: readonly OwnerBooking[], today: LocalDate): TodaySummary {
  const month = today.slice(0, 7);
  let sessionsToday = 0;
  let collectedThisMonthVnd = 0;
  for (const b of bookings) {
    const day = toLocalDate(b.startsAt);
    if (day === today && (isOccupying(b.status) || b.status === 'completed')) sessionsToday++;
    if (day.slice(0, 7) === month) collectedThisMonthVnd += b.paidVnd;
  }
  return { sessionsToday, collectedThisMonthVnd };
}
