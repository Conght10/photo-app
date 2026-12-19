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
  totalVnd: z.number().int(),
  depositVnd: z.number().int(),
  remainingVnd: z.number().int(),
  depositCode: z.string().optional(),
  canMarkShoot: z.boolean().optional(),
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
  history: z.array(
    z.object({
      // Mã lạ không làm hỏng cả màn: mapper bỏ qua.
      event: z.string(),
      fromStatus: z.string().nullish(),
      toStatus: z.string().nullish(),
      at: iso,
    }),
  ),
});

export const customerGetBookingResultSchema = z.union([
  z.object({ ...okBase, summaryOnly: z.literal(true), booking: customerBookingSummarySchema }),
  z.object({ ...okBase, booking: customerBookingDetailSchema }),
]);

/** `customer_register_device` / `customer_unregister_device`. */
export const customerOkResultSchema = z.object({ ...okBase });
