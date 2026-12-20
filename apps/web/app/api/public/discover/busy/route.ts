import { discoverRoute } from '../../../../../src/server/discover-http';
import { busyBatch } from '../../../../../src/server/discover-service';

export const dynamic = 'force-dynamic';

/** GET /api/public/discover/busy?slugs=a,b&from=&to= — dữ liệu giờ bận cho ≤ 20 thợ (docs/28 §4.3). Sau cờ PUBLIC_DISCOVERY_ENABLED; 30/phút. */
export async function GET(request: Request) {
  return discoverRoute(request, ['discoverBusyIp'], 30, busyBatch);
}
