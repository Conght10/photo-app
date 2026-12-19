import { customerFailureEnvelopeSchema, parseIncludes } from '@shotbook/shared';
import type {
  customerBookingDetailSchema,
  customerBookingPaymentResultSchema,
  customerCreateBookingResultSchema,
  customerGetBookingResultSchema,
  customerGetMeResultSchema,
  customerListBookingsResultSchema,
} from '@shotbook/shared';
import type { z } from 'zod';
import type {
  BookingReview,
  CustomerBooking,
  CustomerBookingEvent,
  CustomerBookingListItem,
  CustomerBookingPage,
  CustomerError,
  CustomerFailure,
  CustomerMe,
  CustomerResult,
} from './customer-types';

/** `rating {count, avg?}` của server (avg chỉ khi count ≥ 3, BR-67) → UI `{score, count}`; vắng = chưa có đánh giá. */
export const mapRating = (r: { count: number; avg?: number | undefined } | undefined) => ({
  score: r?.avg ?? null,
  count: r?.count ?? 0,
});

/** Mã server UI hiểu được; mọi mã khác (INTERNAL, NOT_ELIGIBLE…) → NETWORK ("thử lại sau"). */
const KNOWN: ReadonlySet<string> = new Set<string>([
  'ACCOUNT_REQUIRED',
  'FORBIDDEN',
  'VALIDATION',
  'NOT_FOUND',
  'SLOT_TAKEN',
  'TOO_SOON',
  'TOO_FAR',
  'HOLD_LIMIT',
  'INVALID_TRANSITION',
  'RATE_LIMITED',
  'ALREADY_EXISTS',
  'WINDOW_CLOSED',
  'NOT_ELIGIBLE',
  'LIMIT_REACHED',
]);

export const NETWORK: CustomerFailure & { ok: false } = { ok: false, error: 'NETWORK' };

/** Mã lỗi (chuỗi) → CustomerError; không biết → NETWORK. */
export function errorOf(code: string): CustomerError {
  return KNOWN.has(code) ? (code as CustomerError) : 'NETWORK';
}

/** `{ok:false,error,detail?,scope?,existingBookingId?,retryAfterSec?}` → CustomerFailure. */
export function failureOf(data: unknown): CustomerFailure & { ok: false } {
  const env = customerFailureEnvelopeSchema.safeParse(data);
  if (!env.success) return NETWORK;
  const e = env.data;
  const error = errorOf(e.error);
  if (error === 'NETWORK') return NETWORK;
  return {
    ok: false,
    error,
    ...(e.detail ? { detail: e.detail } : {}),
    ...(e.scope ? { scope: e.scope } : {}),
    ...(e.existingBookingId ? { existingBookingId: e.existingBookingId } : {}),
    ...(e.retryAfterSec !== undefined ? { retryAfterSec: e.retryAfterSec } : {}),
    ...(e.codes && e.codes.length > 0 ? { codes: e.codes } : {}),
  };
}

/** Kết quả RPC thô → CustomerResult: lỗi nghiệp vụ, hoặc zod rồi map; sai hình dạng → NETWORK. */
export function parseRpcResult<S extends z.ZodType, T>(
  data: unknown,
  schema: S,
  map: (value: z.infer<S>) => T,
): CustomerResult<T> {
  if (typeof data === 'object' && data !== null && 'ok' in data && data.ok === false)
    return failureOf(data);
  const parsed = schema.safeParse(data);
  if (!parsed.success) return NETWORK;
  return { ok: true, value: map(parsed.data) };
}

// ---------------------------------------------------------------- hồ sơ
type DetailReview = NonNullable<z.infer<typeof customerBookingDetailSchema>['review']>;

/** `canEdit` theo dữ liệu server: còn hạn sửa (`editableUntil` so với `serverNow`), thợ chưa trả lời, chưa bị ẩn. */
function mapReview(r: DetailReview, serverNow: string): BookingReview {
  return {
    rating: r.rating,
    body: r.body ?? null,
    status: r.status,
    editableUntil: r.editableUntil,
    ownerReplied: r.ownerReply !== undefined,
    canEdit:
      r.ownerReply === undefined &&
      r.status !== 'hidden' &&
      Date.parse(serverNow) <= Date.parse(r.editableUntil),
  };
}

type MeRpc = z.infer<typeof customerGetMeResultSchema>;

/** `email` không có trong RPC: lấy từ phiên đăng nhập (Supabase Auth). */
export function mapMe(r: MeRpc, email: string | null): CustomerMe {
  return {
    id: r.id,
    displayName: r.displayName,
    phone: r.phone,
    email,
    isOwner: r.isOwner,
    pendingDeletion: r.pendingDeletion,
    notifyShootReminders: r.notifyShootReminders,
    notifyReviewPrompts: r.notifyReviewPrompts,
    trust: {
      level: r.trust.level,
      completedCount: r.trust.completedCount,
      distinctOwners: r.trust.distinctOwners,
      ...(r.trust.nextLevel ? { nextLevel: r.trust.nextLevel } : {}),
      ...(r.trust.progress ? { progress: r.trust.progress } : {}),
    },
  };
}

// ---------------------------------------------------------------- đặt lịch
export const mapCreated = (r: z.infer<typeof customerCreateBookingResultSchema>) => ({
  bookingId: r.bookingId,
  status: r.status,
  holdExpiresAt: r.holdExpiresAt ?? null,
  serverNow: r.serverNow,
});

export const mapPayment = (r: z.infer<typeof customerBookingPaymentResultSchema>) => ({
  payment: r.payment,
  depositVnd: r.depositVnd,
  depositCode: r.depositCode,
  holdExpiresAt: r.holdExpiresAt,
  serverNow: r.serverNow,
  clientClaimedPaid: r.clientClaimedPaid,
});

/** Con trỏ phân trang: server trả `{startsAt,id}`, UI giữ chuỗi → JSON. */
export const encodeCursor = (c: { startsAt: string; id: string }): string => JSON.stringify(c);

export function mapListPage(
  r: z.infer<typeof customerListBookingsResultSchema>,
): CustomerBookingPage {
  return {
    items: r.items.map((i): CustomerBookingListItem => ({
      bookingId: i.bookingId,
      status: i.status,
      packageName: i.packageName,
      startsAt: i.startsAt,
      endsAt: i.endsAt,
      photographer: {
        slug: i.photographer.slug,
        displayName: i.photographer.displayName,
        avatarUrl: i.photographer.avatar ?? null,
      },
      totalVnd: i.totalVnd,
      depositVnd: i.depositVnd,
      clientClaimedPaid: i.clientClaimedPaid,
      claimedPaidAt: i.claimedPaidAt ?? null,
      holdExpiresAt: i.holdExpiresAt ?? null,
      canReview: i.canReview,
      reviewed: i.reviewed,
    })),
    nextCursor: r.nextCursor ? encodeCursor(r.nextCursor) : null,
  };
}

// ---------------------------------------------------------------- chi tiết lịch
const EVENT_KIND: Readonly<Record<string, CustomerBookingEvent['kind']>> = {
  created: 'held',
  claimed_paid: 'claimed_paid',
  confirmed: 'confirmed',
  rescheduled: 'rescheduled',
  cancelled: 'cancelled',
  completed: 'completed',
  expired: 'expired',
  approval_expired: 'expired',
};

type GetBookingRpc = z.infer<typeof customerGetBookingResultSchema>;

export function mapBooking(r: GetBookingRpc, nowIso: string): CustomerBooking {
  if ('summaryOnly' in r) {
    const b = r.booking;
    // Quá 30 ngày (BR-14): chỉ còn tóm tắt — tiền/ngày kết thúc không có, để 0 / bằng giờ bắt đầu.
    return {
      bookingId: b.bookingId,
      status: b.status,
      serverNow: nowIso,
      clientClaimedPaid: false,
      claimedPaidAt: null,
      totalVnd: 0,
      depositVnd: 0,
      remainingVnd: 0,
      depositCode: null,
      startsAt: b.startsAt,
      endsAt: b.startsAt,
      packageName: b.packageName,
      includes: parseIncludes(undefined),
      location: null,
      note: null,
      cancelPolicy: null,
      holdExpiresAt: null,
      photographer: { slug: b.photographer.slug, displayName: b.photographer.displayName },
      events: [],
      canReview: false,
      reviewed: false,
      canMarkShoot: false,
      review: null,
    };
  }
  const b = r.booking;
  const events: CustomerBookingEvent[] = [];
  for (const h of b.history) {
    const kind = EVENT_KIND[h.event];
    if (!kind) continue;
    events.push({
      at: h.at,
      kind,
      ...(kind === 'rescheduled' && h.fromStartsAt && h.toStartsAt
        ? { fromStartsAt: h.fromStartsAt, toStartsAt: h.toStartsAt }
        : {}),
    });
  }
  return {
    bookingId: b.bookingId,
    status: b.status,
    serverNow: b.serverNow,
    clientClaimedPaid: b.clientClaimedPaid,
    claimedPaidAt: b.claimedPaidAt ?? null,
    totalVnd: b.totalVnd,
    depositVnd: b.depositVnd,
    remainingVnd: b.remainingVnd,
    depositCode: b.depositCode ?? null,
    startsAt: b.startsAt,
    endsAt: b.endsAt,
    packageName: b.packageName,
    includes: parseIncludes(b.includes),
    location: b.location ?? null,
    note: b.note ?? null,
    cancelPolicy: b.cancelPolicy ?? null,
    holdExpiresAt: b.holdExpiresAt ?? null,
    photographer: {
      slug: b.photographer.slug,
      displayName: b.photographer.displayName,
      ...(b.photographer.phone ? { phone: b.photographer.phone } : {}),
    },
    ...(b.refundSummary ? { refundSummary: b.refundSummary } : {}),
    events,
    // `canReview` không có trong chi tiết: repository bổ sung từ `customer_get_review_context` khi cần.
    canReview: false,
    reviewed: b.review !== undefined,
    canMarkShoot: b.canMarkShoot ?? false,
    review: b.review ? mapReview(b.review, b.serverNow) : null,
  };
}
