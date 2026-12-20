import type { BookingStatus } from '@shotbook/shared';

/** Hình dạng booking phía app thợ — khớp cột bảng bookings (docs/03) ở dạng camelCase. */
export type OwnerBooking = {
  id: string;
  clientId: string;
  clientName: string;
  clientPhone: string;
  packageName: string;
  startsAt: string;
  endsAt: string;
  location: string | null;
  note: string | null;
  totalVnd: number;
  depositVnd: number;
  paidVnd: number;
  depositCode: string;
  /** Token trang khách /b/<token> — chủ lịch được xem để gửi lại link (BF-04). */
  publicToken: string;
  source?: 'web' | 'app' | 'manual';
  status: BookingStatus;
  holdExpiresAt: string | null;
  claimedPaidAt: string | null;
};

export type BookingEvent = {
  id: string;
  bookingId: string;
  at: string;
  kind:
    | 'created'
    | 'claimed_paid'
    | 'confirmed'
    | 'cancelled'
    | 'rescheduled'
    | 'completed'
    | 'expired'
    /** Thợ duyệt lịch chờ duyệt → chờ cọc (BR-81; server ghi event = trạng thái đích). */
    | 'awaiting_deposit'
    | 'approval_expired';
};
