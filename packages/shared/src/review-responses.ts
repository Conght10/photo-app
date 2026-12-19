import { z } from 'zod';

/**
 * Schema KẾT QUẢ RPC đánh giá / đã lưu / thông báo kiểm duyệt (docs/28 §2.12–2.14, §5.3;
 * migration 20261219000021, 20261219000025). Khoá vắng vì SQL dùng `jsonb_strip_nulls`.
 */
const iso = z.string();
const okBase = { ok: z.literal(true) };

export const REVIEW_STATUSES = ['published', 'held', 'hidden'] as const;

export const reviewContextSchema = z.object({
  ...okBase,
  eligible: z.boolean(),
  reason: z.string().optional(),
  deadline: iso.optional(),
  existing: z
    .object({
      reviewId: z.string().uuid(),
      rating: z.number().int().min(1).max(5),
      body: z.string().optional(),
      status: z.enum(REVIEW_STATUSES),
      editableUntil: iso,
      editable: z.boolean(),
      ownerReplied: z.boolean(),
    })
    .optional(),
});

export const submitReviewResultSchema = z.object({
  ...okBase,
  reviewId: z.string().uuid(),
  status: z.enum(REVIEW_STATUSES),
  editableUntil: iso,
});

export const markShootHappenedSchema = z.object({ ...okBase, reviewDeadline: iso });

export const publicReviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  body: z.string().optional(),
  authorDisplay: z.string(),
  shootMonth: z.string().optional(),
  ownerReply: z.string().optional(),
  editedAt: iso.optional(),
});

/** `public_get_reviews`; `avg` chỉ có khi count ≥ RATING_MIN_COUNT (BR-67). */
export const publicReviewsSchema = z.object({
  ...okBase,
  items: z.array(publicReviewSchema),
  nextCursor: z.number().int().nullish(), // RPC trả null (không strip) khi hết trang
  summary: z
    .object({
      count: z.number().int(),
      avg: z.number().optional(),
      distribution: z.record(z.string(), z.number().int()).optional(),
    })
    .nullish(), // chỉ có ở trang đầu
});

export const savedIdsSchema = z.object({ ...okBase, slugs: z.array(z.string()) });

/** Một thông báo kiểm duyệt cho khách (`customer_list_moderation_notices`); không lộ người báo (X27). */
export const moderationNoticeSchema = z.object({
  actionId: z.number().int(),
  kind: z.string(),
  level: z.number().int().min(0).max(4),
  reasonCode: z.string().optional(),
  createdAt: iso,
  expiresAt: iso.optional(),
  active: z.boolean(),
  appealable: z.boolean(),
  appealDeadline: iso.optional(),
  appeal: z
    .object({ status: z.string(), decidedAt: iso.optional(), decisionReasonCode: z.string().optional() })
    .optional(),
});
export const customerModerationNoticesSchema = z.object({ ...okBase, items: z.array(moderationNoticeSchema) });
