import { readJsonBody } from '../server/http';
import { listAudit, listCatalog, upsertCatalog } from './admin-service';
import { failureResponse, jsonOf } from './result';
import type { OpsHandlerDef } from './route-factory';
import { auditQuerySchema, catalogQuerySchema, catalogUpsertBodySchema } from './schemas';

const validation = () => failureResponse(400, 'VALIDATION');
const query = (request: Request) => Object.fromEntries(new URL(request.url).searchParams);
type NoParams = Record<string, never>;

/** Đọc danh mục: moderator được (cần tên thể loại ở hàng chờ); sửa: chỉ admin. */
export const catalogListHandler: OpsHandlerDef<NoParams> = {
  name: 'catalog.list',
  async run({ request, deps, operator }) {
    const q = catalogQuerySchema.safeParse(query(request));
    if (!q.success) return validation();
    return jsonOf(await listCatalog({ deps, operator }, q.data.kind));
  },
};

export const catalogUpsertHandler: OpsHandlerDef<NoParams> = {
  name: 'catalog.upsert',
  minRole: 'admin',
  async run({ request, deps, operator }) {
    const body = catalogUpsertBodySchema.safeParse(await readJsonBody(request));
    if (!body.success) return validation();
    return jsonOf(await upsertCatalog({ deps, operator }, body.data));
  },
};

export const auditListHandler: OpsHandlerDef<NoParams> = {
  name: 'audit.list',
  minRole: 'admin',
  async run({ request, deps, operator }) {
    const q = auditQuerySchema.safeParse(query(request));
    if (!q.success) return validation();
    return jsonOf(await listAudit({ deps, operator }, q.data));
  },
};
