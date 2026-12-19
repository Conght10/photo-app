import { publicReviewsSchema, slugSchema } from '@shotbook/shared';
import type { PublicDeps } from './public-service';
import { fail, ok } from './result';

/** K2b/W1 (docs/28 §5.5): đánh giá đã `published`, ≤ 10/trang; chỉ gọi RPC `public_get_reviews` (service_role). */
export async function getPublicReviews(deps: PublicDeps, slug: string, cursor: number) {
  if (!slugSchema.safeParse(slug).success || !Number.isInteger(cursor) || cursor < 0) return fail('VALIDATION');
  const raw = await deps.rpc('public_get_reviews', { p_slug: slug, p_cursor: cursor, p_limit: 10 });
  const parsed = publicReviewsSchema.safeParse(raw);
  if (!parsed.success) {
    const code = (raw as { error?: unknown } | null)?.error;
    return fail(code === 'NOT_FOUND' ? 'NOT_FOUND' : 'INTERNAL');
  }
  return ok({
    items: parsed.data.items,
    nextCursor: parsed.data.nextCursor ?? null,
    summary: parsed.data.summary ?? null,
  });
}
