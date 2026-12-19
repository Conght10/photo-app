import { z } from 'zod';

/**
 * Kết quả RPC đã lưu + đánh giá công khai qua API web cho app khách (docs/28 §4.2, §5.3, §5.5; migration 20261219000021).
 * Khoá vắng vì SQL dùng `jsonb_strip_nulls`.
 */
const media = z.object({ mediaId: z.string().uuid() });

export const savedPhotographerSchema = z.object({
  slug: z.string(),
  displayName: z.string(),
  tagline: z.string().optional(),
  avatar: media.optional(),
  cover: media.passthrough().optional(),
  regions: z.array(z.string()).optional(),
  categories: z.array(z.string()).optional(),
  /** Tên tiếng Việt, song song với `categories` (slug). */
  categoryNames: z.array(z.string()).optional(),
  minPriceVnd: z.number().int().optional(),
  verified: z.boolean().optional(),
  isListed: z.boolean().optional(),
  /** Chỉ có khi `count >= 3`. */
  rating: z.object({ count: z.number().int(), avg: z.number().optional() }).optional(),
});

/** `customer_list_saved`: `nextCursor` = `{ at, o }` (con trỏ keyset) hoặc vắng. */
export const customerListSavedResultSchema = z.object({
  ok: z.literal(true),
  items: z.array(savedPhotographerSchema),
  hasMore: z.boolean().optional(),
  nextCursor: z.object({ at: z.string(), o: z.string() }).nullish(),
});

export const customerSaveResultSchema = z.object({ ok: z.literal(true), saved: z.boolean().optional() });

/**
 * Thân JSON của `GET /api/public/profile/:slug/reviews` (không có `ok`) và kết quả RPC `customer_get_reviews`
 * (có thêm `ok`, zod bỏ qua). Mỗi đánh giá có `id` (uuid mờ) để báo cáo; khoá `id` vắng chỉ khi API web cũ.
 */
export const webPublicReviewsSchema = z.object({
  items: z.array(
    z.object({
      id: z.string().uuid().optional(),
      rating: z.number().int().min(1).max(5),
      body: z.string().optional(),
      authorDisplay: z.string(),
      shootMonth: z.string().optional(),
      ownerReply: z.string().optional(),
      editedAt: z.string().optional(),
    }),
  ),
  nextCursor: z.number().int().nullish(),
  summary: z
    .object({ count: z.number().int(), avg: z.number().optional() })
    .passthrough()
    .nullish(),
});
