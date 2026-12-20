import { z } from 'zod';
import { BOOKING_STATUSES } from './booking-status';
import { TRUST_LEVELS } from './constants';
import { HOLD_LIMIT_SCOPES } from './errors';

/**
 * Schema KẾT QUẢ của các RPC `customer_*` (docs/28 §5.3). Nguồn sự thật là SQL
 * (20261219000012_customer_accounts.sql, 20261219000013_customer_trust.sql); khoá có thể vắng vì SQL dùng
 * `jsonb_strip_nulls`. App map sang camelCase/`null` riêng (apps/mobile/src/data/customer-mappers.ts).
 */

const iso = z.string();
const status = z.enum(BOOKING_STATUSES);

/** `{ ok:false, error, ... }` — mã lạ do phía gọi quyết định (→ NETWORK), không ép enum ở đây. */
export const customerFailureEnvelopeSchema = z.object({
  ok: z.literal(false),
  error: z.string(),
  detail: z.string().optional(),
  scope: z.enum(HOLD_LIMIT_SCOPES).optional(),
  existingBookingId: z.string().uuid().optional(),
  retryAfterSec: z.number().int().optional(),
  /** `NOT_ELIGIBLE`: lý do (vd. `['NOT_COMPLETED']`) — `rpc_error_detail(..., p_codes)`. */
  codes: z.array(z.string()).optional(),
});

const okBase = { ok: z.literal(true) };

export const customerTrustSchema = z.object({
  level: z.enum(TRUST_LEVELS),
  completedCount: z.number().int(),
  distinctOwners: z.number().int(),
  nextLevel: z.enum(TRUST_LEVELS).optional(),
  progress: z
    .object({
      completed: z.number().int(),
      distinctOwners: z.number().int(),
      accountDays: z.number().int(),
    })
    .optional(),
});

/** `customer_ensure_profile`: không có trust/thông báo — app gọi thêm `customer_get_me`. */
export const customerEnsureProfileResultSchema = z.object({
  ...okBase,
  id: z.string().uuid(),
  displayName: z.string(),
  phone: z.string().nullable(),
  isOwner: z.boolean(),
  termsAccepted: z.boolean(),
});

export const customerGetMeResultSchema = z.object({
  ...okBase,
  id: z.string().uuid(),
  displayName: z.string(),
  phone: z.string().nullable(),
  isOwner: z.boolean(),
  pendingDeletion: z.boolean(),
  notifyShootReminders: z.boolean(),
  notifyReviewPrompts: z.boolean(),
  termsVersion: z.string(),
  trust: customerTrustSchema,
});

export const customerCreateBookingResultSchema = z.object({
  ...okBase,
  bookingId: z.string().uuid(),
  status,
  holdExpiresAt: iso.nullish(),
  serverNow: iso,
});

export const customerBookingPaymentResultSchema = z.object({
  ...okBase,
  payment: z.object({ bankBin: z.string(), accountNo: z.string(), accountName: z.string() }),
  depositVnd: z.number().int(),
  depositCode: z.string(),
  holdExpiresAt: iso,
  serverNow: iso,
  clientClaimedPaid: z.boolean(),
});

export const customerClaimPaidResultSchema = z.object({ ...okBase, holdExpiresAt: iso.nullish() });

export const customerListItemSchema = z.object({
  bookingId: z.string().uuid(),
  status,
  packageName: z.string(),
  startsAt: iso,
  endsAt: iso,
  photographer: z.object({
    slug: z.string(),
    displayName: z.string(),
    avatar: z.string().nullish(),
  }),
  totalVnd: z.number().int(),
  depositVnd: z.number().int(),
  clientClaimedPaid: z.boolean(),
  claimedPaidAt: iso.nullish(),
  /** Chỉ khi hiệu lực `awaiting_deposit` (còn hạn giữ chỗ). */
  holdExpiresAt: iso.nullish(),
  canReview: z.boolean(),
  reviewed: z.boolean(),
});

export const customerListBookingsResultSchema = z.object({
  ...okBase,
  items: z.array(customerListItemSchema),
  nextCursor: z.object({ startsAt: iso, id: z.string().uuid() }).nullish(),
});

/** Lịch cũ > 30 ngày sau buổi chụp (BR-14): chỉ còn bản tóm tắt. */
export const customerBookingSummarySchema = z.object({
  bookingId: z.string().uuid(),
  status,
  packageName: z.string(),
  startsAt: iso,
  photographer: z.object({ slug: z.string(), displayName: z.string() }),
});

export const CUSTOMER_HISTORY_EVENTS = [
  'created',
  'claimed_paid',
  'confirmed',
  'cancelled',
  'rescheduled',
  'expired',
  'completed',
  'no_show',
  'awaiting_deposit',
  'approval_expired',
  'shoot_marked',
] as const;

export const customerBookingDetailSchema = z.object({
  bookingId: z.string().uuid(),
  status,
  serverNow: iso,
  clientClaimedPaid: z.boolean(),
  claimedPaidAt: iso.optional(),
  totalVnd: z.number().int(),
  depositVnd: z.number().int(),
  remainingVnd: z.number().int(),
  depositCode: z.string().optional(),
  canMarkShoot: z.boolean().optional(),
  /** `review_eligible` (migration 20261219000031); vắng = false. */
  canReview: z.boolean().optional(),
  packageName: z.string(),
  startsAt: iso,
  endsAt: iso,
  includes: z.unknown().optional(),
  location: z.string().optional(),
  note: z.string().optional(),
  cancelPolicy: z.string().optional(),
  holdExpiresAt: iso.optional(),
  photographer: z.object({
    slug: z.string(),
    displayName: z.string(),
    phone: z.string().optional(),
  }),
  refundSummary: z
    .object({ kind: z.enum(['full', 'partial', 'none']), amountVnd: z.number().int() })
    .optional(),
  /** Đánh giá của chính khách cho lịch này (migration 20261219000022); vắng = chưa đánh giá. */
  review: z
    .object({
      rating: z.number().int().min(1).max(5),
      body: z.string().optional(),
      status: z.enum(['published', 'held', 'hidden']),
      editableUntil: iso,
      ownerReply: z.string().optional(),
      /** Server quyết: còn hạn sửa, thợ chưa trả lời, chưa bị ẩn (migration 20261219000031). */
      canEdit: z.boolean(),
    })
    .optional(),
  history: z.array(
    z.object({
      // Mã lạ không làm hỏng cả màn: mapper bỏ qua.
      event: z.string(),
      fromStatus: z.string().nullish(),
      toStatus: z.string().nullish(),
      at: iso,
      /** Chỉ sự kiện `rescheduled`. */
      fromStartsAt: iso.optional(),
      toStartsAt: iso.optional(),
    }),
  ),
});

export const customerGetBookingResultSchema = z.union([
  z.object({ ...okBase, summaryOnly: z.literal(true), booking: customerBookingSummarySchema }),
  z.object({ ...okBase, booking: customerBookingDetailSchema }),
]);

/** `customer_register_device` / `customer_unregister_device`. */
export const customerOkResultSchema = z.object({ ...okBase });

// ---------------------------------------------------------------- đọc công khai cho app (migration 20261219000014)
const media = z.object({
  id: z.string().uuid(),
  width: z.number().int().optional(),
  height: z.number().int().optional(),
  blurhash: z.string().optional(),
  categoryId: z.number().int().optional(),
  caption: z.string().optional(),
  altText: z.string().optional(),
  /** Đường dẫn tương đối trong bucket `portfolio-public` (docs/28 §3.2). */
  paths: z.object({ w480: z.string(), w1080: z.string(), w1920: z.string() }),
});
export type PublicMedia = z.infer<typeof media>;

/** `customer_get_photographer_page` = `public_get_profile` + `holdHours`/`minNoticeHours`; slug cũ → `redirectTo`. */
export const customerPhotographerPageResultSchema = z.union([
  z.object({ ...okBase, redirectTo: z.string() }),
  z.object({
    ...okBase,
    profile: z.object({
      slug: z.string(),
      displayName: z.string(),
      bio: z.string().nullish(),
      timezone: z.string(),
      cancelPolicy: z.string().nullish(),
      holdHours: z.number().int(),
      minNoticeHours: z.number().int(),
      tagline: z.string().optional(),
      yearsExperience: z.number().int().optional(),
      verified: z.boolean().optional(),
      cover: media.optional(),
      avatar: media.optional(),
      styles: z.array(z.object({ slug: z.string(), name: z.string() })).optional(),
      regions: z
        .array(z.object({ id: z.number().int(), name: z.string(), isPrimary: z.boolean() }))
        .optional(),
      categories: z.array(z.object({ id: z.number().int(), name: z.string() })).optional(),
      sampleCount: z.number().int().optional(),
      /** Có từ migration 20261219000028; `avg` chỉ khi `count >= 3` (BR-67). */
      rating: z.object({ count: z.number().int().nonnegative(), avg: z.number().optional() }).optional(),
    }),
    packages: z.array(
      z.object({
        id: z.string().uuid(),
        name: z.string(),
        description: z.string().nullish(),
        priceVnd: z.number().int(),
        durationMin: z.number().int(),
        depositPercent: z.number().int(),
        depositVnd: z.number().int(),
        includes: z.unknown().optional(),
        // Bước L (BR-80): true chỉ khi gói bật duyệt tay và cọc > 0.
        requiresApproval: z.boolean().optional(),
      }),
    ),
  }),
]);

const range = z.object({ startsAt: iso, endsAt: iso });

/** `customer_get_slots_data`: dữ liệu thô cho `computeSlots` + `daysOff` (ngày nghỉ, khác "kín") + độ dài gói. */
export const customerSlotsDataResultSchema = z.object({
  ...okBase,
  timeZone: z.string(),
  bufferMin: z.number().int(),
  minNoticeHours: z.number().int(),
  holdHours: z.number().int(),
  serverNow: iso,
  rules: z.array(z.object({ weekday: z.number().int(), startTime: z.string(), endTime: z.string() })),
  timeOff: z.array(range),
  busy: z.array(range),
  daysOff: z.array(z.string()),
  packages: z.array(z.object({ id: z.string().uuid(), durationMin: z.number().int() })),
});
