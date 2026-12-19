import { z } from 'zod';
import { normalizePhone } from './phone';
import { MAX_RANGE_DAYS } from './slots';
import { diffDays, parseLocalDate } from './time';

/** Schema cho dữ liệu đi qua ranh giới công khai (docs/04-api.md). */

const trimmed = (max: number) => z.string().trim().max(max);

export const slugSchema = z.string().regex(/^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/, 'SLUG_FORMAT');

export const phoneSchema = z
  .string()
  .max(25)
  .transform((v, ctx) => {
    const e164 = normalizePhone(v);
    if (!e164) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'PHONE_INVALID' });
      return z.NEVER;
    }
    return e164;
  });

const localDateSchema = z.string().refine((v) => {
  try {
    parseLocalDate(v);
    return true;
  } catch {
    return false;
  }
}, 'DATE_INVALID');

export const slotsQuerySchema = z
  .object({
    slug: slugSchema,
    packageId: z.string().uuid(),
    from: localDateSchema,
    to: localDateSchema,
  })
  .refine((q) => {
    const span = diffDays(q.from, q.to);
    return span >= 0 && span < MAX_RANGE_DAYS;
  }, 'RANGE_INVALID');

export const publicClientSchema = z.object({
  name: trimmed(80).min(1),
  phone: phoneSchema,
  zalo: trimmed(50).optional(),
  email: z.string().trim().email().max(254).optional().or(z.literal('')),
});

export const createBookingRequestSchema = z.object({
  slug: slugSchema,
  packageId: z.string().uuid(),
  startsAt: z.string().datetime({ offset: false }),
  client: publicClientSchema,
  location: trimmed(300).optional(),
  note: trimmed(1000).optional(),
  privacyAck: z.literal(true),
  turnstileToken: z.string().min(1).max(2048),
});

export type CreateBookingRequest = z.infer<typeof createBookingRequestSchema>;

export const publicTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{32}$/);

export const DEPOSIT_CODE_REGEX = /^SB[2-9A-HJ-NP-Z]{6}$/;

/** BF-15 / W5: báo cáo trang thợ. Khớp check constraint của `abuse_reports` (detail ≤ 1000, contact ≤ 100). */
export const REPORT_REASONS = ['scam', 'impersonation', 'inappropriate', 'other'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

export const reportRequestSchema = z.object({
  slug: slugSchema,
  reason: z.enum(REPORT_REASONS),
  detail: trimmed(1000).optional(),
  contact: trimmed(100).optional(),
  turnstileToken: z.string().min(1).max(2048),
});

export type ReportRequest = z.infer<typeof reportRequestSchema>;

/* ---------------------------------------------------------------- phía khách (docs/28 §5.3, bước E/K) */

export const TERMS_VERSION_MAX = 40;

export const BOOKING_ENTRIES = ['discovery', 'saved', 'deep_link'] as const;
export type BookingEntry = (typeof BOOKING_ENTRIES)[number];

/** `customer_ensure_profile`. SĐT E.164 (D17: khách tự nhập, không xác minh SMS); null được khi đăng nhập (K4). */
export const customerEnsureProfileSchema = z.object({
  displayName: trimmed(80).min(1),
  phone: phoneSchema.nullable().optional(),
  termsVersion: trimmed(TERMS_VERSION_MAX).min(1),
  deviceHash: z.string().trim().max(128).nullable().optional(),
});
export type CustomerEnsureProfileInput = z.infer<typeof customerEnsureProfileSchema>;

/** SĐT di động Việt Nam E.164 — bắt buộc khi giữ lịch từ app (`PHONE_REQUIRED`). */
export const VN_MOBILE_E164 = /^\+84[35789][0-9]{8}$/;

/** `customer_create_booking`. `clientRequestId` do app sinh một lần cho mỗi lần nhấn "Giữ lịch". */
export const customerCreateBookingSchema = z.object({
  slug: slugSchema,
  packageId: z.string().uuid(),
  startsAt: z.string().datetime(),
  contact: z
    .object({
      name: trimmed(80).optional(),
      phone: phoneSchema.refine((v) => VN_MOBILE_E164.test(v), 'PHONE_REQUIRED').optional(),
      zalo: trimmed(50).optional(),
    })
    .default({}),
  location: trimmed(300).optional(),
  note: trimmed(1000).optional(),
  privacyVersion: trimmed(TERMS_VERSION_MAX).optional(),
  clientRequestId: z.string().uuid().optional(),
  entry: z.enum(BOOKING_ENTRIES).optional(),
});
export type CustomerCreateBookingInput = z.infer<typeof customerCreateBookingSchema>;

export const customerListBookingsSchema = z.object({
  scope: z.enum(['upcoming', 'past']),
  cursor: z.object({ startsAt: z.string().datetime(), id: z.string().uuid() }).nullish(),
  limit: z.number().int().min(1).max(20).default(20),
});
export type CustomerListBookingsInput = z.infer<typeof customerListBookingsSchema>;

export const bookingIdSchema = z.object({ bookingId: z.string().uuid() });

/** `owner_get_booking_trust` (≤ 100 lịch). */
export const ownerGetBookingTrustSchema = z.object({
  bookingIds: z.array(z.string().uuid()).min(1).max(100),
});

/** `owner_block_customer` / `owner_unblock_customer`. */
export const ownerBlockCustomerSchema = bookingIdSchema;
export const ownerUnblockCustomerSchema = z.object({ blockId: z.string().uuid() });

/** `customer_register_device` / `customer_unregister_device` (token Expo như `owner_register_device`). */
export const EXPO_PUSH_TOKEN_REGEX = /^ExponentPushToken\[[A-Za-z0-9_-]{10,100}\]$/;
export const customerRegisterDeviceSchema = z.object({
  token: z.string().regex(EXPO_PUSH_TOKEN_REGEX),
  platform: z.enum(['ios', 'android']),
});
