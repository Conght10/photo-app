import { cachedPublicRoute } from '../../../../../../src/server/discover-http';
import { getPublicMedia } from '../../../../../../src/server/public-service';
import { fail } from '../../../../../../src/server/result';

export const dynamic = 'force-dynamic';

/**
 * GET /api/public/profile/:slug/media?cursor=&category= — ảnh mẫu đã duyệt, ≤ 24/trang (docs/28 §5.5, K2a).
 * Không sau cờ discovery. Chỉ trả URL bản đã xử lý của ảnh `approved` (RPC lọc), không có đường dẫn gốc.
 */
export async function GET(request: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  return cachedPublicRoute(request, ['profileIp'], 60, async (deps, params) => {
    const rawCursor = params.get('cursor');
    const rawCategory = params.get('category');
    const cursor = rawCursor === null || rawCursor === '' ? 0 : Number(rawCursor);
    const category = rawCategory === null || rawCategory === '' ? null : Number(rawCategory);
    if (!Number.isInteger(cursor) || cursor < 0 || cursor > 100_000) return fail('VALIDATION');
    if (category !== null && !Number.isInteger(category)) return fail('VALIDATION');
    return getPublicMedia(deps, slug, cursor, category);
  });
}
