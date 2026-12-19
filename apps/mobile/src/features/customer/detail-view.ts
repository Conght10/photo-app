import { formatVnd } from '@shotbook/shared';
import type { CustomerBooking, CustomerBookingEvent } from '@/data/customer-types';
import { formatMoment } from '@/lib/datetime';
import { formatHoldDeadline } from './hold-time';
import { customerScreenStrings } from './strings';

const d = customerScreenStrings.detail;

export type DetailAction = 'pay' | 'review' | null;

export type DetailTodo = {
  text: string;
  /** Thẻ ấm E1 CHỈ khi khách đã báo chuyển (docs/25 K8 #2). */
  warm: boolean;
  /** Nút đáy (BottomBar); không có việc → không có nút (K8 #9). */
  action: DetailAction;
};

/**
 * "Việc cần làm" theo trạng thái (docs/25 §4.2). Không bao giờ nói đã nhận tiền: chỉ thợ xác nhận (ADR-006).
 * Lịch bậc Mới (`pending_confirmation` có cọc) hiện câu "thợ sẽ gọi hoặc nhắn" thay vì "thợ đang xem".
 */
export function todoFor(b: CustomerBooking): DetailTodo {
  switch (b.status) {
    case 'awaiting_deposit':
      if (b.clientClaimedPaid && b.claimedPaidAt)
        return { text: d.todoClaimed(formatMomentTime(b.claimedPaidAt)), warm: true, action: null };
      return {
        text: d.todoPay(
          formatVnd(b.depositVnd),
          b.holdExpiresAt ? formatHoldDeadline(b.holdExpiresAt) : '',
        ),
        warm: false,
        action: 'pay',
      };
    case 'pending_confirmation':
      return {
        text: b.depositVnd > 0 ? d.todoPendingNew : d.todoPending,
        warm: false,
        action: null,
      };
    case 'confirmed':
      return { text: d.todoConfirmed, warm: false, action: null };
    case 'completed':
      return {
        text: d.todoCompleted,
        warm: false,
        action: b.canReview && !b.reviewed ? 'review' : null,
      };
    case 'expired':
      return { text: d.todoExpired, warm: false, action: null };
    case 'cancelled':
    case 'no_show':
      return { text: d.todoCancelled, warm: false, action: null };
  }
}

const formatMomentTime = (iso: string): string => formatMoment(iso).split(' · ')[1] ?? '';

/** Liên hệ thợ hiện khi có SĐT/Zalo (server đã áp D10); cả nhóm ẩn nếu không có. */
export const hasContact = (b: CustomerBooking): boolean =>
  Boolean(b.photographer.phone ?? b.photographer.zalo);

export function eventText(e: CustomerBookingEvent): string {
  const ev = d.events;
  if (e.kind === 'rescheduled')
    return ev.rescheduled(
      e.fromStartsAt ? formatMoment(e.fromStartsAt) : '',
      e.toStartsAt ? formatMoment(e.toStartsAt) : '',
    );
  return ev[e.kind];
}
