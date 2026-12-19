/**
 * Nội dung push cho thợ từ một dòng `notifications_outbox` (docs/04 §6).
 * Tối thiểu hoá PII: KHÔNG tên khách, SĐT, địa điểm, ghi chú — push đi qua máy chủ Apple/Google.
 * `data` chỉ chứa id để app mở đúng màn hình và tải dữ liệu thật qua API có RLS.
 *
 * File này không import gì: Edge Function `notify` (Deno) dùng trực tiếp theo đường dẫn tương đối.
 */

export type PushKind =
  | 'booking_created'
  | 'claimed_paid'
  | 'hold_expiring'
  | 'hold_limit'
  | 'tomorrow_reminder'
  | 'bank_changed'
  | 'pending_reminder'
  | 'plan_changed'
  | 'profile_suspended'
  | 'media_decision'
  | 'appeal_decided'
  | 'verification_decided'
  | 'review_received'
  | 'review_hidden'
  | 'moderation_notice'
  | 'report_resolved'
  // Khách (docs/28 §7.1, bước F/I)
  | 'review_replied'
  | 'review_prompt'
  | 'account_suspended'
  // Khách (docs/28 §7.1)
  | 'booking_held'
  | 'hold_expired'
  | 'deposit_confirmed'
  | 'booking_cancelled'
  | 'booking_approved_pay'
  | 'booking_rescheduled';

export type PushAudience = 'owner' | 'customer';

export type PushContent = {
  title: string;
  body: string;
  // `audience` chỉ có khi là tin cho khách; vắng = tin cho thợ (app mở đúng màn nhờ trường này).
  data: { kind: PushKind; audience?: 'customer'; bookingId?: string };
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const pushStrings = {
  bookingCreated: 'Có lịch mới',
  awaitingDeposit: (vnd: string) => `Chờ cọc ${vnd}`,
  awaitingApproval: 'Chờ bạn duyệt',
  claimedPaid: 'Khách báo đã chuyển cọc',
  claimedPaidBody: (vnd: string, code: string) =>
    `${vnd} · ${code} — kiểm tra tài khoản và xác nhận`,
  holdExpiring: 'Sắp hết hạn giữ lịch',
  holdExpiringBody: (when: string, at: string) => `Lịch ${when} hết hạn giữ chỗ lúc ${at}`,
  holdLimit: 'Nhiều lịch đang chờ cọc',
  holdLimitBody: (n: number) => `Có ${n} lịch chờ cọc. Kiểm tra nếu bất thường.`,
  tomorrow: 'Lịch ngày mai',
  tomorrowBody: (n: number) => `Bạn có ${n} lịch chụp ngày mai.`,
  bankChanged: 'Tài khoản nhận cọc đã đổi',
  bankChangedBody: (last4: string) => `…${last4}. Không phải bạn? Mở app ngay.`,
  pendingReminder: 'Có lịch chờ bạn duyệt',
  pendingReminderBody: 'Mở app để duyệt hoặc từ chối.',
  planChanged: 'Gói tài khoản đã đổi',
  planPro: 'Đã bật gói Pro.',
  planFree: 'Gói Pro đã hết hạn, tài khoản về gói miễn phí.',
  suspended: 'Trang đặt lịch của bạn tạm bị khoá',
  suspendedBody: 'Mở app để xem lý do và liên hệ hỗ trợ.',
  mediaApproved: 'Ảnh mẫu đã được duyệt',
  mediaRejected: 'Ảnh mẫu chưa được duyệt',
  mediaBody: 'Mở app để xem chi tiết.',
  appealUpheld: 'Khiếu nại được chấp nhận',
  appealRejected: 'Kết quả khiếu nại',
  appealBody: 'Mở app để xem kết quả.',
  verifApproved: 'Hồ sơ đã được xác minh',
  verifRejected: 'Xác minh chưa được duyệt',
  verifRevoked: 'Huy hiệu xác minh đã bị gỡ',
  verifRecheck: 'Cần xác minh lại tài khoản nhận cọc',
  verifBody: 'Mở app để xem chi tiết.',
  reviewReceived: 'Có đánh giá mới',
  reviewReceivedBody: 'Mở app để xem đánh giá.',
  reviewHidden: 'Một đánh giá đã bị ẩn',
  moderationNotice: 'Thông báo từ Shotbook',
  moderationBody: 'Mở app để xem chi tiết và khiếu nại nếu cần.',
  reportResolved: 'Báo cáo của bạn đã được xử lý',
  reportResolvedBody: 'Cảm ơn bạn đã giúp giữ cộng đồng an toàn.',
  fromApp: 'Khách tìm thấy bạn trên app',
} as const;

// Tin cho khách (docs/28 §7.1). Tên thợ là thông tin công khai nên được phép; không SĐT/địa điểm/ghi chú.
const customerStrings = {
  held: 'Đã giữ lịch',
  heldPay: (at: string, name: string, time: string) =>
    `${at} với ${name}. Chuyển cọc trước ${time} để giữ chỗ.`,
  heldApproval: (at: string, name: string) => `${at} với ${name}. Chờ thợ duyệt.`,
  holdExpiring: 'Sắp hết hạn giữ lịch',
  holdExpiringBody: (at: string, time: string) => `Lịch ${at} hết hạn giữ chỗ lúc ${time}.`,
  holdExpired: 'Lịch giữ chỗ đã hết hạn',
  holdExpiredBody: (at: string) => `Lịch ${at} đã được nhả. Bạn có thể đặt lại.`,
  approvalExpiredBody: 'Thợ chưa xác nhận kịp, giờ này đã được mở lại.',
  confirmed: 'Thợ đã xác nhận cọc',
  confirmedBody: (at: string) => `Lịch ${at} đã được xác nhận.`,
  cancelled: 'Lịch đã bị huỷ',
  cancelledBody: (at: string) => `Lịch ${at} đã được thợ huỷ. Mở app để xem chính sách hoàn cọc.`,
  approved: 'Thợ đã duyệt lịch',
  approvedBody: (time: string) => `Chuyển cọc trước ${time} để giữ chỗ.`,
  rescheduled: 'Lịch đã được dời',
  rescheduledBody: (at: string) => `Lịch mới: ${at}.`,
  reviewReplied: 'Thợ đã trả lời đánh giá của bạn',
  reviewRepliedBody: 'Mở app để xem phản hồi.',
  reviewPrompt: 'Buổi chụp thế nào?',
  reviewPromptBody: 'Chia sẻ đánh giá để giúp người khác chọn thợ.',
  reviewHidden: 'Đánh giá của bạn đã bị ẩn',
  moderationNotice: 'Thông báo từ Shotbook',
  moderationBody: 'Mở app để xem chi tiết và khiếu nại nếu cần.',
  reportResolved: 'Báo cáo của bạn đã được xử lý',
  reportResolvedBody: 'Cảm ơn bạn đã giúp giữ cộng đồng an toàn.',
  accountSuspended: 'Tài khoản tạm bị khoá',
  accountSuspendedBody: 'Mở app để xem lý do và khiếu nại.',
  appealUpheld: 'Khiếu nại được chấp nhận',
  appealRejected: 'Kết quả khiếu nại',
  appealBody: 'Mở app để xem kết quả.',
} as const;

type Payload = Record<string, unknown>;

const str = (p: Payload, key: string): string | null =>
  typeof p[key] === 'string' ? (p[key] as string) : null;
const int = (p: Payload, key: string): number | null =>
  typeof p[key] === 'number' && Number.isSafeInteger(p[key]) ? (p[key] as number) : null;
const bookingIdOf = (p: Payload): string | null => {
  const id = str(p, 'bookingId');
  return id && UUID.test(id) ? id : null;
};

function vnd(amount: number): string {
  const grouped = Math.abs(amount)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${amount < 0 ? '-' : ''}${grouped} ₫`;
}

function parts(iso: string, timeZone: string): { day: string; time: string } | null {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return null;
  // Tự ghép từ formatToParts: dấu phân cách của Intl khác nhau giữa ICU (Node/Deno/Hermes).
  const got: Record<string, string> = {};
  for (const part of new Intl.DateTimeFormat('en-GB', {
    timeZone,
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(ms))) {
    got[part.type] = part.value;
  }
  return { day: `${got.day}/${got.month}`, time: `${got.hour}:${got.minute}` };
}

const when = (iso: string | null, tz: string): string | null => {
  const p = iso ? parts(iso, tz) : null;
  return p ? `${p.day} ${p.time}` : null;
};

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

function buildCustomerPushContent(kind: string, p: Payload, timeZone: string): PushContent | null {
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
