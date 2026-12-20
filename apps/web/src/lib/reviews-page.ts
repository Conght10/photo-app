import { publicReviewSchema } from '@shotbook/shared';
import { z } from 'zod';

const pageSchema = z.object({
  items: z.array(publicReviewSchema),
  nextCursor: z.number().int().nonnegative().nullable(),
});
export type ReviewsPage = z.infer<typeof pageSchema>;
export type FetchLike = (input: string) => Promise<{ ok: boolean; json: () => Promise<unknown> }>;

/** W1 "Xem thêm": gọi `GET /api/public/profile/:slug/reviews?cursor=`; lỗi mạng/định dạng → null (UI hiện "Thử lại"). */
export async function fetchReviewsPage(fetchFn: FetchLike, slug: string, cursor: number): Promise<ReviewsPage | null> {
  try {
    const res = await fetchFn(`/api/public/profile/${encodeURIComponent(slug)}/reviews?cursor=${cursor}`);
    if (!res.ok) return null;
    const parsed = pageSchema.safeParse(await res.json());
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
