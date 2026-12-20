// Tách từ push.ts (giữ nguyên hành vi). Import có đuôi `.ts` vì Edge Function (Deno) dùng trực tiếp theo đường dẫn tương đối.
import { type Payload, bookingIdOf, parts, str, when } from './push-format.ts';
import { customerStrings } from './push-strings.ts';
import type { PushContent } from './push-types.ts';

export function buildCustomerPushContent(kind: string, p: Payload, timeZone: string): PushContent | null {
  const c = customerStrings;
  const id = bookingIdOf(p);
  const at = when(str(p, 'startsAt'), timeZone);
  const holdTime = (() => {
    const iso = str(p, 'holdExpiresAt');
    return iso ? (parts(iso, timeZone)?.time ?? null) : null;
  })();
  const plain = { audience: 'customer' as const };
  switch (kind) {
    case 'review_replied':
      return { title: c.reviewReplied, body: c.reviewRepliedBody, data: { kind, ...plain } };
    case 'review_hidden':
      return { title: c.reviewHidden, body: c.moderationBody, data: { kind, ...plain } };
    case 'moderation_notice':
      return { title: c.moderationNotice, body: c.moderationBody, data: { kind, ...plain } };
    case 'report_resolved':
      return { title: c.reportResolved, body: c.reportResolvedBody, data: { kind, ...plain } };
    case 'account_suspended':
      return { title: c.accountSuspended, body: c.accountSuspendedBody, data: { kind, ...plain } };
    case 'appeal_decided': {
      const result = str(p, 'result');
      if (result !== 'upheld' && result !== 'rejected') return null;
      const title = result === 'upheld' ? c.appealUpheld : c.appealRejected;
      return { title, body: c.appealBody, data: { kind, ...plain } };
    }
    default:
      break;
  }
  if (!id) return null;
  const data = { audience: 'customer' as const, bookingId: id };

  switch (kind) {
    case 'booking_held': {
      const name = str(p, 'photographerName');
      if (!at || !name) return null;
      const body = holdTime ? c.heldPay(at, name, holdTime) : c.heldApproval(at, name);
      return { title: c.held, body, data: { kind, ...data } };
    }
    case 'hold_expiring':
      return at && holdTime
        ? { title: c.holdExpiring, body: c.holdExpiringBody(at, holdTime), data: { kind, ...data } }
        : null;
    case 'hold_expired':
      if (!at) return null;
      return {
        title: c.holdExpired,
        body: str(p, 'reason') === 'approval' ? c.approvalExpiredBody : c.holdExpiredBody(at),
        data: { kind, ...data },
      };
    case 'deposit_confirmed':
      return at ? { title: c.confirmed, body: c.confirmedBody(at), data: { kind, ...data } } : null;
    case 'booking_cancelled':
      return at ? { title: c.cancelled, body: c.cancelledBody(at), data: { kind, ...data } } : null;
    case 'booking_approved_pay':
      return holdTime
        ? { title: c.approved, body: c.approvedBody(holdTime), data: { kind, ...data } }
        : null;
    case 'review_prompt':
      return { title: c.reviewPrompt, body: c.reviewPromptBody, data: { kind, ...data } };
    case 'booking_rescheduled':
      return at
        ? { title: c.rescheduled, body: c.rescheduledBody(at), data: { kind, ...data } }
        : null;
    default:
      return null;
  }
}
