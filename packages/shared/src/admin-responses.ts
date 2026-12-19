import { z } from 'zod';
import { verificationStatusSchema } from './verification-responses';

/**
 * Schema KẾT QUẢ RPC vận hành dạng danh sách (docs/28 §5.7; migration 20261219000026 `admin_list_reports`,
 * 20261219000017 `admin_list_verifications`). Khoá vắng vì SQL dùng `jsonb_strip_nulls`; `nextCursor` là null khi hết trang.
 */
const iso = z.string();
const okBase = { ok: z.literal(true) };

export const REPORT_TARGET_TYPES = ['profile', 'media', 'review', 'customer', 'booking'] as const;
export const REPORT_STATUSES = ['open', 'in_review', 'actioned', 'dismissed'] as const;
export const REPORT_SEVERITIES = ['s1', 's2', 's3'] as const;

export const adminReportSchema = z.object({
  reportId: z.string().uuid(),
  targetType: z.enum(REPORT_TARGET_TYPES),
  targetId: z.string().uuid().optional(),
  targetOwnerId: z.string().uuid().optional(),
  targetSlug: z.string().optional(),
  reason: z.string(),
  detail: z.string().optional(),
  severity: z.enum(REPORT_SEVERITIES).optional(),
  status: z.enum(REPORT_STATUSES),
  reporterRole: z.string().optional(),
  claimBasis: z.string().optional(),
  snapshot: z.record(z.string(), z.unknown()).optional(),
  createdAt: iso,
  resolution: z.string().optional(),
  handledAt: iso.optional(),
  openCountSameTarget: z.number().int().nonnegative(),
});
export type AdminReport = z.infer<typeof adminReportSchema>;

export const adminReportsListSchema = z.object({
  ...okBase,
  items: z.array(adminReportSchema),
  nextCursor: z.number().int().nullish(),
});

export const VERIFICATION_METHODS = ['manual_id', 'ekyc'] as const;

export const adminVerificationItemSchema = z.object({
  verificationId: z.string().uuid(),
  ownerId: z.string().uuid(),
  displayName: z.string(),
  status: verificationStatusSchema,
  method: z.enum(VERIFICATION_METHODS).optional(),
  submittedAt: iso.optional(),
  transferClaimed: z.boolean(),
  recheckDeadline: iso.optional(),
  declaredName: z.string().optional(),
});
export type AdminVerificationItem = z.infer<typeof adminVerificationItemSchema>;

export const adminVerificationsListSchema = z.object({
  ...okBase,
  items: z.array(adminVerificationItemSchema),
  nextCursor: z.number().int().nullish(),
});
