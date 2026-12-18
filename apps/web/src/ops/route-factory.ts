import { RpcError } from '../server/postgrest';
import { authorizeOperator, sameOriginOk } from './guard';
import { isOpsHost } from './host';
import { failureResponse } from './result';
import type { Aal, Operator, OpsDeps, OpsRole } from './types';

export type OpsContext<P> = { request: Request; params: P; operator: Operator; deps: OpsDeps };
export type AnonymousContext<P> = { request: Request; params: P; deps: OpsDeps };

export type OpsHandlerDef<P> = {
  /** Tên ổn định để test duyệt qua mọi handler. */
  name: string;
  minRole?: OpsRole;
  minAal?: Aal;
  run: (ctx: OpsContext<P>) => Promise<Response>;
};

/** Handler không cần phiên (đăng nhập, đăng xuất): vẫn kiểm đúng host vận hành + Origin. */
export type AnonymousHandlerDef<P> = {
  name: string;
  run: (ctx: AnonymousContext<P>) => Promise<Response>;
};

export type RouteCtx<P> = { params: Promise<P> };

const noParams = Promise.resolve({});

/**
 * Bọc mọi Route Handler `/api/ops/*`. Mọi route PHẢI đi qua `route()` hoặc `anonymousRoute()`
 * (có test quét thư mục app/api/ops để chắc không có route trần).
 */
export function createOpsRoute(getDeps: () => Promise<OpsDeps>) {
  function route<P extends Record<string, string> = Record<string, never>>(def: OpsHandlerDef<P>) {
    return async (request: Request, ctx?: RouteCtx<P>): Promise<Response> => {
      try {
        const deps = await getDeps();
        const host = request.headers.get('host');
        const guard = await authorizeOperator(deps, {
          host,
          ...(def.minRole ? { minRole: def.minRole } : {}),
          ...(def.minAal ? { minAal: def.minAal } : {}),
        });
        if (!guard.ok) return failureResponse(guard.status, guard.code);
        if (!sameOriginOk(request)) return failureResponse(403, 'BAD_ORIGIN');
        const params = (await (ctx?.params ?? noParams)) as P;
        return await def.run({ request, params, operator: guard.operator, deps });
      } catch (e) {
        // Operator bị thu hồi giữa chừng → RPC báo 403; còn lại là lỗi bất ngờ. Không ghi nội dung lỗi (có thể chứa PII).
        if (e instanceof RpcError && e.httpStatus === 403)
          return failureResponse(403, 'NOT_OPERATOR');
        return failureResponse(500, 'INTERNAL');
      }
    };
  }

  function anonymousRoute<P extends Record<string, string> = Record<string, never>>(
    def: AnonymousHandlerDef<P>,
  ) {
    return async (request: Request, ctx?: RouteCtx<P>): Promise<Response> => {
      try {
        const deps = await getDeps();
        if (!isOpsHost(request.headers.get('host'), deps.opsHost))
          return failureResponse(404, 'NOT_FOUND');
        if (!sameOriginOk(request)) return failureResponse(403, 'BAD_ORIGIN');
        const params = (await (ctx?.params ?? noParams)) as P;
        return await def.run({ request, params, deps });
      } catch {
        return failureResponse(500, 'INTERNAL');
      }
    };
  }

  return { route, anonymousRoute };
}
