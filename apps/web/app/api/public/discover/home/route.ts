import { discoverRoute } from '../../../../../src/server/discover-http';
import { discoverHome } from '../../../../../src/server/discover-service';

export const dynamic = 'force-dynamic';

/** GET /api/public/discover/home?region= — các nhóm gợi ý (docs/28 §4.3). Sau cờ PUBLIC_DISCOVERY_ENABLED. */
export async function GET(request: Request) {
  return discoverRoute(request, ['searchIp'], 60, discoverHome);
}
