import { MODERATION_REJECT_CODES } from '@shotbook/shared';
import { z } from 'zod';

/** Lý do vận hành bắt buộc, khớp `admin_require_reason` (≥ 5 ký tự sau khi cắt khoảng trắng). */
export const reasonSchema = z.string().trim().min(5).max(500);
const uuid = z.guid();
const codeToken = z.string().regex(/^[A-Za-z0-9_]{1,40}$/);

export const loginBodySchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(200),
});
export const totpCodeSchema = z.string().regex(/^[0-9]{6}$/);
export const mfaVerifyBodySchema = z.object({ factorId: uuid, code: totpCodeSchema });

export const mediaIdParamSchema = z.object({ id: uuid });
export const numericIdParamSchema = z.object({ id: z.string().regex(/^[0-9]{1,15}$/) });

/** approve: chỉ cần lý do. reject: mã P01..P09 + lý do; P09 bắt buộc ghi chú (≤ 200). */
export const mediaDecisionBodySchema = z.discriminatedUnion('decision', [
  z.object({ decision: z.literal('approve'), reason: reasonSchema }).strict(),
  z
    .object({
      decision: z.literal('reject'),
      reasonCode: z.enum(MODERATION_REJECT_CODES),
      note: z.string().trim().max(200).optional(),
      reason: reasonSchema,
    })
    .strict()
    .refine((b) => b.reasonCode !== 'P09' || (b.note ?? '').length > 0, {
      path: ['note'],
      message: 'P09 requires a note',
    }),
]);
export type MediaDecisionBody = z.infer<typeof mediaDecisionBodySchema>;

export const batchApproveBodySchema = z
  .object({ mediaIds: z.array(uuid).min(1).max(50), reason: reasonSchema })
  .strict()
  .refine((b) => new Set(b.mediaIds).size === b.mediaIds.length, { path: ['mediaIds'] });

export const queueQuerySchema = z.object({
  cursor: z.coerce.number().int().min(0).max(100000).default(0),
  onlyUnflagged: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
});

export const appealsQuerySchema = z.object({
  status: z.enum(['open', 'upheld', 'rejected', 'all']).default('open'),
  cursor: z.coerce.number().int().min(0).max(100000).default(0),
});

export const appealDecisionBodySchema = z
  .object({
    decision: z.enum(['upheld', 'rejected']),
    reasonCode: codeToken,
    reason: reasonSchema,
    forceSameActor: z.boolean().optional(),
  })
  .strict();

export const catalogKindSchema = z.enum(['regions', 'categories', 'styles']);
export const catalogQuerySchema = z.object({ kind: catalogKindSchema });

const slug = z
  .string()
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)
  .max(60);
const name = z.string().trim().min(1).max(60);
const sortOrder = z.number().int().min(-32768).max(32767);
const entryId = z.number().int().min(1).max(32767).nullable();
const common = { id: entryId, slug, name, sortOrder, active: z.boolean(), reason: reasonSchema };

export const catalogUpsertBodySchema = z.discriminatedUnion('kind', [
  z
    .object({
      kind: z.literal('categories'),
      iconKey: z.string().trim().max(40).nullable(),
      ...common,
    })
    .strict(),
  z.object({ kind: z.literal('styles'), ...common }).strict(),
  z
    .object({
      kind: z.literal('regions'),
      code: z.string().trim().min(1).max(30),
      adminUnitVersion: z.string().trim().min(1).max(20),
      ...common,
    })
    .strict(),
]);
export type CatalogUpsertBody = z.infer<typeof catalogUpsertBodySchema>;

export const auditQuerySchema = z.object({
  action: z
    .string()
    .regex(/^[a-z0-9_]{1,60}$/)
    .optional(),
  actorId: uuid.optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  cursor: z.coerce.number().int().min(1).optional(),
});
