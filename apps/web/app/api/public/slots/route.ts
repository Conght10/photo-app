import { clientIp } from '../../../../src/server/client-ip';
import { publicDeps } from '../../../../src/server/deps';
import { handle } from '../../../../src/server/http';
import { getSlots } from '../../../../src/server/public-service';
import { fail } from '../../../../src/server/result';

export const dynamic = 'force-dynamic';

/** GET /api/public/slots?slug&packageId&from&to — giờ trống (UTC), khoảng ≤ 31 ngày, ≤ 180 ngày tới. */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  return handle(async () => {
    const deps = publicDeps();
    if (!(await deps.limit('slotsIp', clientIp(request.headers)))) return fail('RATE_LIMITED');
    return getSlots(deps, {
      slug: params.get('slug') ?? undefined,
      packageId: params.get('packageId') ?? undefined,
      from: params.get('from') ?? undefined,
      to: params.get('to') ?? undefined,
    });
  });
}
