import { z } from 'zod';

/**
 * Schema KẾT QUẢ RPC xác minh (docs/28 §2.11; migration 20261219000016). Khoá vắng vì SQL dùng `jsonb_strip_nulls`.
 */
export const VERIFICATION_STATUSES = [
  'draft',
  'pending',
  'approved',
  'rejected',
  'needs_recheck',
  'revoked',
  'expired',
  'cancelled',
] as const;
export const verificationStatusSchema = z.enum(VERIFICATION_STATUSES);

const iso = z.string();

/** `owner_get_verification`: không có dòng nào thì chỉ `{ ok: true }`. */
export const ownerVerificationSchema = z.object({
  ok: z.literal(true),
  verificationId: z.string().uuid().optional(),
  status: verificationStatusSchema.optional(),
  rejectCode: z.string().optional(),
  submittedAt: iso.optional(),
  reviewedAt: iso.optional(),
  recheckDeadline: iso.optional(),
  verificationCode: z.string().optional(),
  codeExpiresAt: iso.optional(),
  transferClaimed: z.boolean().optional(),
  filesUploaded: z.object({ front: z.boolean(), selfie: z.boolean() }).optional(),
});
export type OwnerVerification = z.infer<typeof ownerVerificationSchema>;

export const ownerStartVerificationSchema = z.object({
  ok: z.literal(true),
  verificationId: z.string().uuid(),
  verificationCode: z.string(),
  codeExpiresAt: iso,
});
