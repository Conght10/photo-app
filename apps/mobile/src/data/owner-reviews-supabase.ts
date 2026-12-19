import {
  OWNER_REVIEW_COLUMNS,
  ownerReplyReviewResultSchema,
  ownerReviewRowSchema,
} from '@shotbook/shared';
import type { Db } from '@/lib/supabase';
import { toLocalDate } from '@/lib/datetime';
import { callRpc, dropValue, failure, type MediaResult } from './media-result';
import type { OwnerReview, OwnerReviewsRepository, ReviewSnapshot } from './owner-reviews-types';

/** Điểm trung bình chỉ hiện từ ngưỡng này (BR-67); khớp `RATING_MIN_COUNT` phía server. */
const MIN_FOR_AVERAGE = 3;

/**
 * Đánh giá phía thợ: ĐỌC thẳng bảng `reviews` qua RLS (cột được grant, docs/28 §2.11 / X20), ghi qua `owner_reply_review`,
 * `owner_report`. Điểm/số lượng lấy từ `photographer_public` (chủ đọc được hàng của mình).
 */
export function createSupabaseOwnerReviewsRepository(db: Db): OwnerReviewsRepository {
  return {
    async list(): Promise<MediaResult<ReviewSnapshot>> {
      try {
        const [rows, pub] = await Promise.all([
          db
            .from('reviews')
            .select(`${OWNER_REVIEW_COLUMNS},bookings(starts_at)`)
            .order('created_at', { ascending: false })
            .limit(200),
          db.from('photographer_public').select('rating_count, rating_sum').maybeSingle(),
        ]);
        if (rows.error || pub.error) return failure('NETWORK');
        const items: OwnerReview[] = [];
        for (const raw of rows.data as unknown[]) {
          const row = ownerReviewRowSchema.safeParse(raw);
          if (!row.success) continue;
          const start = (raw as { bookings?: { starts_at?: unknown } | null }).bookings?.starts_at;
          const r = row.data;
          items.push({
            id: r.id,
            authorName: r.author_display,
            shootMonth: typeof start === 'string' ? toLocalDate(start).slice(0, 7) : null,
            rating: r.rating,
            body: r.body ?? '',
            reply: r.owner_reply,
            status: r.status,
            createdAt: r.created_at,
          });
        }
        const count = pub.data?.rating_count ?? 0;
        const sum = pub.data?.rating_sum ?? 0;
        return {
          ok: true,
          value: { items, count, average: count >= MIN_FOR_AVERAGE ? sum / count : null },
        };
      } catch {
        return failure('NETWORK');
      }
    },

    async reply(reviewId, reply) {
      const r = await callRpc(db, 'owner_reply_review', { p_review_id: reviewId, p_reply: reply });
      if (!r.ok) return r;
      return ownerReplyReviewResultSchema.safeParse(r.value).success ? dropValue(r) : failure('NETWORK');
    },

    async report(reviewId, reason, detail) {
      return dropValue(
        await callRpc(db, 'owner_report', {
          p_target_type: 'review',
          p_target_id: reviewId,
          p_reason: reason,
          p_detail: detail ? detail : null,
        }),
      );
    },
  };
}
