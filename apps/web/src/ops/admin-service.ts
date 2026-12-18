import { scrubString } from '@shotbook/shared';
import { z } from 'zod';
import {
  auditResultSchema,
  catalogResultSchema,
  type AuditPage,
  type AuditRow,
  type CatalogItem,
} from './media-types';
import { isRpcOk, opsFail, opsOk, rpcFailure, type OpsResult } from './result';
import type { CatalogUpsertBody } from './schemas';
import type { Operator, OpsDeps } from './types';

type Ctx = { deps: OpsDeps; operator: Operator };
export const AUDIT_PAGE_SIZE = 50;

const DENIED_KEYS = /phone|token|account|bank|email|path|url|secret|password/i;

/** Dữ liệu audit chỉ nên có id + mã; vẫn lọc thêm: bỏ khoá nghi PII, che SĐT/token/JWT trong chuỗi (scrubString), không lồng quá 2 cấp. */
export function redactAuditData(data: unknown, depth = 0): unknown {
  if (typeof data === 'string') return scrubString(data);
  if (typeof data !== 'object' || data === null) return data;
  if (depth >= 2) return '[...]';
  if (Array.isArray(data)) return data.slice(0, 20).map((v) => redactAuditData(v, depth + 1));
  return Object.fromEntries(
    Object.entries(data)
      .filter(([k]) => !DENIED_KEYS.test(k))
      .map(([k, v]) => [k, redactAuditData(v, depth + 1)]),
  );
}

export async function listCatalog(
  { deps, operator }: Ctx,
  kind: 'regions' | 'categories' | 'styles',
): Promise<OpsResult<{ items: CatalogItem[] }>> {
  const raw = await deps.rpc('admin_list_catalog', {
    p_kind: kind,
    p_include_inactive: true,
    p_actor: operator.uid,
  });
  if (!isRpcOk(raw)) return rpcFailure(raw);
  const r = catalogResultSchema.safeParse(raw);
  return r.success ? opsOk(r.data) : opsFail('INTERNAL');
}

export async function upsertCatalog(
  { deps, operator }: Ctx,
  body: CatalogUpsertBody,
): Promise<OpsResult<{ id: number }>> {
  const base = {
    p_id: body.id,
    p_slug: body.slug,
    p_name: body.name,
    p_sort_order: body.sortOrder,
    p_active: body.active,
    p_reason: body.reason,
    p_actor: operator.uid,
  };
  const [fn, args] =
    body.kind === 'categories'
      ? ['admin_upsert_category', { ...base, p_icon_key: body.iconKey }]
      : body.kind === 'styles'
        ? ['admin_upsert_style_tag', base]
        : [
            'admin_upsert_region',
            { ...base, p_code: body.code, p_admin_unit_version: body.adminUnitVersion },
          ];
  const raw = await deps.rpc(fn, args);
  if (!isRpcOk(raw)) return rpcFailure(raw);
  const r = z.object({ id: z.number() }).safeParse(raw);
  return r.success ? opsOk(r.data) : opsFail('INTERNAL');
}

export type AuditQuery = {
  action?: string | undefined;
  actorId?: string | undefined;
  from?: string | undefined;
  to?: string | undefined;
  cursor?: number | undefined;
};

/** `to` là NGÀY (gồm cả ngày đó) → cận trên loại trừ = đầu ngày kế tiếp, theo giờ Việt Nam (UTC+7). */
export function dayBoundsVn(from?: string, to?: string): { from?: string; to?: string } {
  const out: { from?: string; to?: string } = {};
  if (from) out.from = `${from}T00:00:00+07:00`;
  if (to) {
    const next = new Date(`${to}T00:00:00+07:00`);
    next.setUTCDate(next.getUTCDate() + 1);
    out.to = next.toISOString();
  }
  return out;
}

export async function listAudit(
  { deps, operator }: Ctx,
  q: AuditQuery,
): Promise<OpsResult<AuditPage>> {
  const filters = {
    ...(q.action ? { action: q.action } : {}),
    ...(q.actorId ? { actorId: q.actorId } : {}),
    ...dayBoundsVn(q.from, q.to),
  };
  const raw = await deps.rpc('admin_list_audit', {
    p_filters: filters,
    p_cursor: q.cursor ?? null,
    p_limit: AUDIT_PAGE_SIZE,
    p_actor: operator.uid,
  });
  if (!isRpcOk(raw)) return rpcFailure(raw);
  const r = auditResultSchema.safeParse(raw);
  if (!r.success) return opsFail('INTERNAL');
  const items: AuditRow[] = r.data.items.map((row) => ({
    ...row,
    ...(row.reason ? { reason: scrubString(row.reason) } : {}),
    ...(row.data ? { data: redactAuditData(row.data) as Record<string, unknown> } : {}),
  }));
  return opsOk({ items, nextCursor: r.data.nextCursor ?? null });
}
