import { isOccupying, type BookingStatus } from './booking-status';

/** BF-13: thợ gõ từ này để xác nhận xoá tài khoản. */
export const DELETE_CONFIRM_WORD = 'XOA';

/** Không phân biệt hoa thường, bỏ khoảng trắng hai đầu. */
export function isDeleteConfirmed(input: string): boolean {
  return input.trim().toUpperCase() === DELETE_CONFIRM_WORD;
}

/** BF-13: số lịch sắp tới (còn chiếm giờ, chưa bắt đầu) để cảnh báo trước khi xoá. */
export function countUpcomingBookings(
  bookings: readonly { status: BookingStatus; startsAt: string }[],
  nowMs: number,
): number {
  return bookings.filter((b) => isOccupying(b.status) && Date.parse(b.startsAt) > nowMs).length;
}
