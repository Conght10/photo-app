import { z } from 'zod';
import { REVIEW_STATUSES } from './review-responses';

/**
 * Phía thợ với đánh giá (docs/28 §2.11, §12.3). Không có RPC liệt kê: thợ đọc thẳng `reviews` qua RLS với các cột được
 * grant (không có `customer_id`, `hold_reason_codes`, `counts_in_score`, `edit_deadline`) nên đây là schema HÀNG PostgREST
 * (snake_case, null thay cho khoá vắng). `owner_reply_review` chỉ trả `{ ok: true }`.
 */
export const OWNER_REVIEW_COLUMNS =
  'id,booking_id,rating,body,author_display,status,hidden_reason_code,edited_at,owner_reply,owner_replied_at,created_at' as const;

export const ownerReviewRowSchema = z.object({
  id: z.string().uuid(),
  booking_id: z.string().uuid(),
  rating: z.number().int().min(1).max(5),
  body: z.string().nullable(),
  author_display: z.string(),
  status: z.enum(REVIEW_STATUSES),
  hidden_reason_code: z.string().nullable(),
  edited_at: z.string().nullable(),
  owner_reply: z.string().nullable(),
  owner_replied_at: z.string().nullable(),
  created_at: z.string(),
});
export type OwnerReviewRow = z.infer<typeof ownerReviewRowSchema>;

export const ownerReplyReviewResultSchema = z.object({ ok: z.literal(true) });
