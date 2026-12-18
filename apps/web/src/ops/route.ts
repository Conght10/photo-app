import 'server-only';
import { getOpsDeps } from './deps';
import { createOpsRoute } from './route-factory';

/** Cách DUY NHẤT để khai báo Route Handler `/api/ops/*`: `export const GET = route(handlerDef)`. */
export const { route, anonymousRoute } = createOpsRoute(getOpsDeps);
