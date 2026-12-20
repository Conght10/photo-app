import { ERROR_HTTP_STATUS } from '@shotbook/shared';
import { clientIp } from './client-ip';
import { publicDeps } from './deps';
import { discoveryEnabled } from './discover-service';
import type { RateLimitName } from './rate-limit';
import { fail, type ApiResult } from './result';

/** Cache biên (docs/28 §4.3): khoá theo URL đã chuẩn hoá; không cache khi có Authorization. */
function respond<T>(result: ApiResult<T>, request: Request, sMaxAge: number): Response {
  if (!result.ok) {
    return Response.json(
      { error: { code: result.code } },
      { status: ERROR_HTTP_STATUS[result.code], headers: { 'Cache-Control': 'no-store' } },
    );
  }
  const cacheable = !request.headers.has('authorization');
  return Response.json(result.data, {
    headers: {
      'Cache-Control': cacheable
        ? `public, max-age=0, s-maxage=${sMaxAge}, stale-while-revalidate=${sMaxAge}`
        : 'no-store',
    },
  });
}

/**
 * Khung chung cho `GET /api/public/discover/*`: cờ `PUBLIC_DISCOVERY_ENABLED` (tắt → 404), rate limit theo IP,
 * lỗi bất ngờ → 500 INTERNAL không lộ chi tiết (không log PII).
 */
export async function discoverRoute<T>(
  request: Request,
  limits: RateLimitName[],
  sMaxAge: number,
  run: (deps: ReturnType<typeof publicDeps>, params: URLSearchParams) => Promise<ApiResult<T>>,
): Promise<Response> {
  if (!discoveryEnabled(process.env)) return respond(fail('NOT_FOUND'), request, 0);
  return cachedPublicRoute(request, limits, sMaxAge, run);
}

/** Như `discoverRoute` nhưng KHÔNG sau cờ discovery (danh mục, ảnh mẫu của hồ sơ công khai). */
export async function cachedPublicRoute<T>(
  request: Request,
  limits: RateLimitName[],
  sMaxAge: number,
  run: (deps: ReturnType<typeof publicDeps>, params: URLSearchParams) => Promise<ApiResult<T>>,
): Promise<Response> {
  try {
    const deps = publicDeps();
    const ip = clientIp(request.headers);
    for (const name of limits) {
      if (!(await deps.limit(name, ip))) return respond(fail('RATE_LIMITED'), request, 0);
    }
    return respond(await run(deps, new URL(request.url).searchParams), request, sMaxAge);
  } catch {
    return respond(fail('INTERNAL'), request, 0);
  }
}
