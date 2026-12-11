import { clientIp } from '../../../../../src/server/client-ip';
import { publicDeps } from '../../../../../src/server/deps';
import { handle } from '../../../../../src/server/http';
import { getBooking } from '../../../../../src/server/public-service';
import { fail } from '../../../../../src/server/result';

export const dynamic = 'force-dynamic';

/** GET /api/public/bookings/:token — BR-14; 404 đồng nhất cho token sai/không có/hồ sơ bị khoá. */
export async function GET(request: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  return handle(async () => {
    const deps = publicDeps();
    if (!(await deps.limit('bookingViewIp', clientIp(request.headers))))
      return fail('RATE_LIMITED');
    return getBooking(deps, token);
  });
}
