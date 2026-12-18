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
