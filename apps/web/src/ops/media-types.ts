import { z } from 'zod';

/** Dạng dữ liệu O1 mà UI cần (parse kết quả RPC ở biên server; trường lạ bị bỏ). */
const flags = z.array(z.string()).default([]);

export const queueItemSchema = z.object({
  itemId: z.number(),
  subjectId: z.string(),
  ownerId: z.string().nullable().optional(),
  priority: z.number(),
  flags,
  status: z.enum(['pending', 'claimed', 'decided']),
  claimedBy: z.string().nullable().optional(),
  claimedAt: z.string().nullable().optional(),
  createdAt: z.string(),
  media: z
    .object({
      kind: z.enum(['sample', 'avatar']),
      categoryId: z.number().nullable().optional(),
      width: z.number().nullable().optional(),
      height: z.number().nullable().optional(),
      hasPeople: z.boolean(),
    })
    .nullable()
    .optional(),
});
export type QueueItem = z.infer<typeof queueItemSchema>;

export const queueResultSchema = z.object({
  items: z.array(queueItemSchema),
  nextCursor: z.number().nullable().optional(),
});
export type QueuePage = z.infer<typeof queueResultSchema>;

export const mediaReviewSchema = z.object({
  media: z.object({
    id: z.string(),
    kind: z.enum(['sample', 'avatar']),
    status: z.string(),
    categoryId: z.number().nullable().optional(),
    caption: z.string().nullable().optional(),
    altText: z.string().nullable().optional(),
    width: z.number().nullable().optional(),
    height: z.number().nullable().optional(),
    hasPeople: z.boolean(),
    subjectsConsent: z.boolean(),
    rejectCode: z.string().nullable().optional(),
    createdAt: z.string(),
    filesPurged: z.boolean().optional(),
  }),
  owner: z.object({
    id: z.string(),
    displayName: z.string().nullable().optional(),
    slug: z.string().nullable().optional(),
    status: z.string().nullable().optional(),
    plan: z.string().nullable().optional(),
    memberSince: z.string().nullable().optional(),
    verified: z.boolean(),
    approvedSampleCount: z.number().nullable().optional(),
    rejectedCount: z.number().nullable().optional(),
  }),
  item: z
    .object({
      itemId: z.number(),
      flags,
      status: z.enum(['pending', 'claimed', 'decided']),
      claimedBy: z.string().nullable().optional(),
      claimedAt: z.string().nullable().optional(),
    })
    .nullable()
    .optional(),
  history: z.array(
    z.object({
      decision: z.string(),
      reasonCode: z.string().nullable().optional(),
      note: z.string().nullable().optional(),
      decidedBy: z.string(),
      createdAt: z.string(),
    }),
  ),
});
export type MediaReview = z.infer<typeof mediaReviewSchema>;

export const appealItemSchema = z.object({
  appealId: z.number(),
  subjectType: z.enum(['media', 'action']),
  mediaId: z.string().nullable().optional(),
  body: z.string(),
  status: z.enum(['open', 'upheld', 'rejected']),
  createdAt: z.string(),
  rejectCode: z.string().nullable().optional(),
  originalDecidedBy: z.string().nullable().optional(),
  originalDecidedAt: z.string().nullable().optional(),
});
export type AppealItem = z.infer<typeof appealItemSchema>;
export const appealsResultSchema = z.object({
  items: z.array(appealItemSchema),
  nextCursor: z.number().nullable().optional(),
});
export type AppealsPage = z.infer<typeof appealsResultSchema>;

export const FLAGGED_FOR_BATCH = ['HAS_PEOPLE', 'DUP_OTHER_OWNER'] as const;

export const catalogItemSchema = z.object({
  id: z.number(),
  slug: z.string(),
  name: z.string(),
  sortOrder: z.number(),
  active: z.boolean(),
  usage: z.number(),
  iconKey: z.string().nullable().optional(),
  code: z.string().optional(),
  adminUnitVersion: z.string().optional(),
});
export type CatalogItem = z.infer<typeof catalogItemSchema>;
export const catalogResultSchema = z.object({ items: z.array(catalogItemSchema) });

export const auditRowSchema = z.object({
  id: z.number(),
  createdAt: z.string(),
  actor: z.string(),
  actorId: z.string().nullable().optional(),
  subjectOwnerId: z.string().nullable().optional(),
  action: z.string(),
  reason: z.string().nullable().optional(),
  data: z.record(z.string(), z.unknown()).optional(),
});
export type AuditRow = z.infer<typeof auditRowSchema>;
export const auditResultSchema = z.object({
  items: z.array(auditRowSchema),
  nextCursor: z.number().nullable().optional(),
});
export type AuditPage = z.infer<typeof auditResultSchema>;
