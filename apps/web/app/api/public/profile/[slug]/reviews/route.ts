import { clientIp } from '../../../../../../src/server/client-ip';
import { publicDeps } from '../../../../../../src/server/deps';
import { handle } from '../../../../../../src/server/http';
import { getPublicReviews } from '../../../../../../src/server/public-reviews';
import { fail } from '../../../../../../src/server/result';

export const dynamic = 'force-dynamic';

/** GET /api/public/profile/:slug/reviews?cursor= — đánh giá đã công khai (docs/28 §5.5). Không PII ngoài tên rút gọn. */
export async function GET(request: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  const raw = new URL(request.url).searchParams.get('cursor');
  const cursor = raw === null ? 0 : Number(raw);
  return handle(async () => {
    const deps = publicDeps();
    if (!(await deps.limit('profileIp', clientIp(request.headers)))) return fail('RATE_LIMITED');
    return getPublicReviews(deps, slug, cursor);
  });
}
