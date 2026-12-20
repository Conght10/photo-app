/**
 * Nội dung push cho thợ từ một dòng `notifications_outbox` (docs/04 §6).
 * Tối thiểu hoá PII: KHÔNG tên khách, SĐT, địa điểm, ghi chú — push đi qua máy chủ Apple/Google.
 * `data` chỉ chứa id để app mở đúng màn hình và tải dữ liệu thật qua API có RLS.
 *
 * Edge Function `notify` (Deno) dùng trực tiếp theo đường dẫn tương đối; các module push-*.ts import nhau bằng đuôi `.ts`.
 */

import { buildCustomerPushContent } from './push-customer.ts';
import { type Payload, bookingIdOf, int, parts, str, vnd, when } from './push-format.ts';
import { pushStrings } from './push-strings.ts';
import type { PushAudience, PushContent } from './push-types.ts';

export type { PushAudience, PushContent, PushKind } from './push-types.ts';

/**
 * Trả `null` khi payload không đúng dạng (không gửi gì còn hơn gửi sai). `timeZone` là timezone
 * của hồ sơ thợ, để giờ trong push khớp giờ trong app.
 */
export function buildPushContent(
  kind: string,
  payload: unknown,
  timeZone: string,
  audience: PushAudience = 'owner',
): PushContent | null {
  if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) return null;
  const p = payload as Payload;
  if (audience === 'customer') return buildCustomerPushContent(kind, p, timeZone);
  const s = pushStrings;

  switch (kind) {
    case 'booking_created': {
      const id = bookingIdOf(p);
      const at = when(str(p, 'startsAt'), timeZone);
      const deposit = int(p, 'depositVnd');
      if (!id || !at || deposit === null) return null;
      const tail =
        str(p, 'status') === 'awaiting_deposit' && deposit > 0
          ? s.awaitingDeposit(vnd(deposit))
          : s.awaitingApproval;
      const origin = str(p, 'source') === 'app' ? ` · ${s.fromApp}` : '';
      return {
        title: s.bookingCreated,
        body: `${at} · ${tail}${origin}`,
        data: { kind, bookingId: id },
      };
    }
    case 'claimed_paid': {
      const id = bookingIdOf(p);
      const deposit = int(p, 'depositVnd');
      const code = str(p, 'depositCode');
      if (!id || deposit === null || !code || !/^SB[2-9A-HJ-NP-Z]{6}$/.test(code)) return null;
      return {
        title: s.claimedPaid,
        body: s.claimedPaidBody(vnd(deposit), code),
        data: { kind, bookingId: id },
      };
    }
    case 'hold_expiring': {
      const id = bookingIdOf(p);
      const at = when(str(p, 'startsAt'), timeZone);
      const expires = str(p, 'holdExpiresAt');
      const exp = expires ? parts(expires, timeZone) : null;
      if (!id || !at || !exp) return null;
      return {
        title: s.holdExpiring,
        body: s.holdExpiringBody(at, exp.time),
        data: { kind, bookingId: id },
      };
    }
    case 'hold_limit': {
      const n = int(p, 'pending');
      return n === null ? null : { title: s.holdLimit, body: s.holdLimitBody(n), data: { kind } };
    }
    case 'tomorrow_reminder': {
      const n = int(p, 'count');
      return n === null || n <= 0
        ? null
        : { title: s.tomorrow, body: s.tomorrowBody(n), data: { kind } };
    }
    case 'bank_changed': {
      const last4 = str(p, 'accountLast4');
      return last4 && /^\d{4}$/.test(last4)
        ? { title: s.bankChanged, body: s.bankChangedBody(last4), data: { kind } }
        : null;
    }
    case 'pending_reminder': {
      const id = bookingIdOf(p);
      return id
        ? { title: s.pendingReminder, body: s.pendingReminderBody, data: { kind, bookingId: id } }
        : null;
    }
    case 'plan_changed': {
      const plan = str(p, 'plan');
      if (plan !== 'pro' && plan !== 'free') return null;
      return {
        title: s.planChanged,
        body: plan === 'pro' ? s.planPro : s.planFree,
        data: { kind },
      };
    }
    case 'profile_suspended':
      return { title: s.suspended, body: s.suspendedBody, data: { kind } };
    case 'media_decision': {
      // Gộp 10 phút ở DB; payload chỉ có result (không lý do chi tiết — xem trong app).
      const result = str(p, 'result');
      if (result !== 'approved' && result !== 'rejected') return null;
      return {
        title: result === 'approved' ? s.mediaApproved : s.mediaRejected,
        body: s.mediaBody,
        data: { kind },
      };
    }
    case 'appeal_decided': {
      const result = str(p, 'result');
      if (result !== 'upheld' && result !== 'rejected') return null;
      return {
        title: result === 'upheld' ? s.appealUpheld : s.appealRejected,
        body: s.appealBody,
        data: { kind },
      };
    }
    case 'verification_decided': {
      const result = str(p, 'result');
      const titles: Record<string, string> = {
        approved: s.verifApproved,
        rejected: s.verifRejected,
        revoked: s.verifRevoked,
        needs_recheck: s.verifRecheck,
      };
      const title = result ? titles[result] : undefined;
      return title ? { title, body: s.verifBody, data: { kind } } : null;
    }
    case 'review_received':
      return { title: s.reviewReceived, body: s.reviewReceivedBody, data: { kind } };
    case 'review_hidden':
      return { title: s.reviewHidden, body: s.moderationBody, data: { kind } };
    case 'moderation_notice':
      return { title: s.moderationNotice, body: s.moderationBody, data: { kind } };
    case 'report_resolved':
      return { title: s.reportResolved, body: s.reportResolvedBody, data: { kind } };
    default:
      return null;
  }
}
