import { clientIp } from '../../../../../src/server/client-ip';
import { publicDeps } from '../../../../../src/server/deps';
import { handle } from '../../../../../src/server/http';
import { getProfile } from '../../../../../src/server/public-service';
import { fail } from '../../../../../src/server/result';

export const dynamic = 'force-dynamic';

/** GET /api/public/profile/:slug — hồ sơ P0 + gói đang bật; không SĐT, không tài khoản (docs/04). */
export async function GET(request: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  return handle(async () => {
    const deps = publicDeps();
    if (!(await deps.limit('profileIp', clientIp(request.headers)))) return fail('RATE_LIMITED');
    return getProfile(deps, slug);
  });
}
