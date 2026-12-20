import { cachedPublicRoute } from '../../../../src/server/discover-http';
import { getPublicCatalog } from '../../../../src/server/discover-service';

export const dynamic = 'force-dynamic';

/** GET /api/public/catalog — vùng, thể loại, phong cách (docs/28 §4.3). Không sau cờ discovery; cache edge 1 giờ. */
export async function GET(request: Request) {
  return cachedPublicRoute(request, ['profileIp'], 3600, (deps) => getPublicCatalog(deps));
}
