import type { OwnerBooking } from './booking-model';

export type BookingAction =
  | 'confirmDeposit'
  | 'sendPaymentLink'
  | 'reschedule'
  | 'cancel'
  | 'approve'
  | 'reject'
  | 'sendZaloConfirmation'
  | 'complete'
  | 'noShow';

export type BookingActions = { primary: BookingAction | null; secondary: BookingAction[] };

/** Nút theo trạng thái ở M5 (docs/05 §5, bảng "Nút theo trạng thái"). */
export function actionsFor(
  booking: Pick<OwnerBooking, 'status' | 'startsAt'>,
  nowMs: number,
): BookingActions {
  switch (booking.status) {
    case 'awaiting_deposit':
      return { primary: 'confirmDeposit', secondary: ['sendPaymentLink', 'reschedule', 'cancel'] };
    case 'pending_confirmation':
      return { primary: 'approve', secondary: ['reject'] };
    case 'confirmed':
      return Date.parse(booking.startsAt) > nowMs
        ? { primary: 'sendZaloConfirmation', secondary: ['reschedule', 'cancel'] }
        : { primary: 'complete', secondary: ['noShow'] };
    default:
      return { primary: null, secondary: [] };
  }
}
