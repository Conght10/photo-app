import { publicDeps } from '../../../../../../src/server/deps';
import { handle } from '../../../../../../src/server/http';
import { claimPaid } from '../../../../../../src/server/public-service';

export const dynamic = 'force-dynamic';

/** POST /api/public/bookings/:token/claim-paid — BF-03: idempotent, không đổi status, 5 lần/giờ/token. */
export async function POST(_request: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  return handle(async () => claimPaid(publicDeps(), token));
}
