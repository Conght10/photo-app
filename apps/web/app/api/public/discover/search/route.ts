import { discoverRoute } from '../../../../../src/server/discover-http';
import { searchPhotographers } from '../../../../../src/server/discover-service';

export const dynamic = 'force-dynamic';

/** GET /api/public/discover/search — tìm thợ (docs/28 §4.2). Sau cờ PUBLIC_DISCOVERY_ENABLED; 60/phút + 600/ngày theo IP. */
export async function GET(request: Request) {
  return discoverRoute(request, ['searchIp', 'searchDayIp'], 30, searchPhotographers);
}
