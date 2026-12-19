import { REPORT_SEVERITIES, REPORT_TARGET_TYPES, VERIFICATION_METHODS } from '@shotbook/shared';
import { z } from 'zod';
import { reasonSchema } from './schemas';

const uuid = z.guid();
const cursor = z.coerce.number().int().min(0).max(100000).default(0);

export const uuidParamSchema = z.object({ id: uuid });

/** Mã từ chối xác minh: tài liệu 27 §11.1 chỉ nêu lý do bằng lời, nên khoá thành danh sách đóng (chặt nhất). */
export const VERIFICATION_REJECT_CODES = [
  'DOC_UNCLEAR',
  'NAME_MISMATCH',
  'FACE_MISMATCH',
  'TRANSFER_INVALID',
  'SUSPECTED_FAKE',
] as const;

export const verificationsQuerySchema = z.object({
  status: z
    .enum(['pending', 'needs_recheck', 'approved', 'rejected', 'revoked', 'expired', 'all'])
    .default('pending'),
  method: z.enum(VERIFICATION_METHODS).optional(),
  cursor,
});

/** approve: cả giấy tờ và chuyển thử đều đạt (BR-63) + tên gõ lại từ giấy tờ. reject: kèm mã lý do. */
export const verificationDecisionBodySchema = z.discriminatedUnion('decision', [
  z
    .object({
      decision: z.literal('approve'),
      nameMatchesBank: z.literal(true),
      verifiedName: z.string().trim().min(1).max(80),
      bankCheck: z
        .object({ payerName: z.string().trim().min(1).max(80), at: z.iso.datetime().optional() })
        .strict()
        .optional(),
      reason: reasonSchema,
    })
    .strict(),
  z
    .object({
      decision: z.literal('reject'),
      rejectCode: z.enum(VERIFICATION_REJECT_CODES),
      reason: reasonSchema,
    })
    .strict(),
]);
export type VerificationDecisionBody = z.infer<typeof verificationDecisionBodySchema>;

export const verificationRevokeBodySchema = z
  .object({ ownerId: uuid, reason: reasonSchema })
  .strict();

export const reportsQuerySchema = z.object({
  status: z.enum(['open', 'in_review', 'actioned', 'dismissed', 'all']).default('open'),
  targetType: z.enum(REPORT_TARGET_TYPES).optional(),
  severity: z.enum(REPORT_SEVERITIES).optional(),
  cursor,
});

export const REPORT_ACTIONS = [
  'none',
  'warn',
  'hide_media',
  'hide_review',
  'discovery_hidden',
  'restrict_customer',
  'suspend_owner',
  'suspend_customer',
  'terminate',
] as const;
export type ReportAction = (typeof REPORT_ACTIONS)[number];

/** `resolution` do server suy ra từ hành động, không nhận từ client. */
export const RESOLUTION_OF: Record<ReportAction, string> = {
  none: 'no_action',
  warn: 'warned',
  hide_media: 'hidden',
  hide_review: 'hidden',
  discovery_hidden: 'hidden',
  restrict_customer: 'hidden',
  suspend_owner: 'suspended',
  suspend_customer: 'suspended',
  terminate: 'suspended',
};

export const resolveReportBodySchema = z
  .object({ action: z.enum(REPORT_ACTIONS), reason: reasonSchema })
  .strict();

/** Mỗi loại hành động ↔ bậc cố định (BR-71), khớp ràng buộc trong `internal_apply_moderation_action`. */
export const ACTION_KINDS = {
  warning: { level: 0, subjects: ['profile', 'media', 'review', 'customer'] },
  hide_content: { level: 1, subjects: ['media', 'review'] },
  discovery_hidden: { level: 2, subjects: ['profile'] },
  restrict_customer: { level: 2, subjects: ['customer'] },
  suspend_profile: { level: 3, subjects: ['profile'] },
  suspend_customer: { level: 3, subjects: ['customer'] },
  terminate: { level: 4, subjects: ['profile', 'customer'] },
} as const;
export type ActionKind = keyof typeof ACTION_KINDS;
const kindEnum = z.enum(Object.keys(ACTION_KINDS) as [ActionKind, ...ActionKind[]]);

const codeToken = z.string().regex(/^[A-Z0-9_]{1,40}$/);

export const applyActionBodySchema = z
  .object({
    subjectType: z.enum(['profile', 'media', 'review', 'customer']),
    subjectId: uuid,
    kind: kindEnum,
    reasonCode: codeToken,
    reportId: uuid.optional(),
    expiresAt: z.iso.datetime().optional(),
    reason: reasonSchema,
  })
  .strict()
  .refine((b) => (ACTION_KINDS[b.kind].subjects as readonly string[]).includes(b.subjectType), {
    path: ['kind'],
  });
export type ApplyActionBody = z.infer<typeof applyActionBodySchema>;

export const revokeActionBodySchema = z.object({ reason: reasonSchema }).strict();
export const numericParamSchema = z.object({ id: z.string().regex(/^[0-9]{1,15}$/) });

export const REVIEW_HIDE_CODES = [
  'fake_review',
  'harassment',
  'wrong_info',
  'spam',
  'inappropriate',
  'coerced_review',
  'contact_info',
  'other',
] as const;

export const reviewActionBodySchema = z.discriminatedUnion('op', [
  z
    .object({ op: z.literal('hide'), reasonCode: z.enum(REVIEW_HIDE_CODES), reason: reasonSchema })
    .strict(),
  z
    .object({ op: z.literal('restore'), reasonCode: codeToken, reason: reasonSchema })
    .strict(),
  z.object({ op: z.literal('set_counts'), counts: z.boolean(), reason: reasonSchema }).strict(),
]);
export type ReviewActionBody = z.infer<typeof reviewActionBodySchema>;

export const suspensionBodySchema = z
  .object({
    target: z.enum(['profile', 'customer']),
    op: z.enum(['suspend', 'unsuspend']),
    targetId: uuid,
    reason: reasonSchema,
  })
  .strict();
export type SuspensionBody = z.infer<typeof suspensionBodySchema>;

export const evidenceBodySchema = z
  .object({ requesterKind: z.enum(['customer', 'authority']), reason: reasonSchema })
  .strict();
