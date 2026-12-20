import {
  discoveryBusyBatchResultSchema,
  discoveryHomeResultSchema,
  discoverySearchQuerySchema,
  discoverySearchResultSchema,
  isErrorCode,
  slugSchema,
  type DiscoveryBusyBatchResult,
  type DiscoveryHomeResult,
  type DiscoverySearchResult,
  type ErrorCode,
} from '@shotbook/shared';
import { z } from 'zod';
import type { PublicDeps } from './public-service';
import { fail, ok, type ApiResult } from './result';

/**
 * Khám phá cho khách vãng lai (docs/28 §4.2, §4.3, §4.6): tham số đã validate bằng zod rồi mới gọi RPC `public_*` (service_role).
 * Route nằm sau cờ `PUBLIC_DISCOVERY_ENABLED` (xem `discoveryEnabled`); rate limit theo IP ở route.
 */
const rpcErrorSchema = z.object({ ok: z.literal(false), error: z.string() });

function rpcFailure(raw: unknown): ErrorCode {
  const e = rpcErrorSchema.safeParse(raw);
  return e.success && isErrorCode(e.data.error) ? e.data.error : 'INTERNAL';
}

/** Cờ tắt khẩn cấp cả nhóm route `discover/*` (docs/28 §9.2): chỉ giá trị `true` mới bật. */
export function discoveryEnabled(env: Record<string, string | undefined>): boolean {
  return env['PUBLIC_DISCOVERY_ENABLED']?.trim().toLowerCase() === 'true';
}

/** Chuyển `URLSearchParams` → đối tượng thô cho zod (`cat` = danh sách phân cách dấu phẩy, `cursor` = JSON). */
export function parseSearchParams(params: URLSearchParams): Record<string, unknown> {
  const raw: Record<string, unknown> = {};
  for (const key of ['q', 'region', 'date', 'min', 'max', 'limit', 'sort']) {
    const v = params.get(key);
    if (v !== null && v !== '') raw[key] = v;
  }
  const cat = params.get('cat');
  if (cat) raw['cat'] = cat.split(',').filter((s) => s !== '');
  if (params.get('count') === '1') raw['count'] = true;
  const cursor = params.get('cursor');
  if (cursor) {
    try {
      raw['cursor'] = JSON.parse(cursor);
    } catch {
      raw['cursor'] = null;   // sẽ bị zod từ chối → VALIDATION
    }
  }
  return raw;
}

export async function searchPhotographers(
  deps: PublicDeps,
  params: URLSearchParams,
): Promise<ApiResult<DiscoverySearchResult>> {
  const q = discoverySearchQuerySchema.safeParse(parseSearchParams(params));
  if (!q.success) return fail('VALIDATION');
  const v = q.data;
  const raw = await deps.rpc('public_search_photographers', {
    p_query: v.q ?? null,
    p_region_id: v.region ?? null,
    p_category_ids: v.cat ?? null,
    p_date: v.date ?? null,
    p_budget_min: v.min ?? null,
    p_budget_max: v.max ?? null,
    p_cursor: v.cursor ?? null,
    p_limit: v.limit,
    p_sort: v.sort,
    p_with_count: v.count,
  });
  const parsed = discoverySearchResultSchema.safeParse(raw);
  return parsed.success ? ok(parsed.data) : fail(rpcFailure(raw));
}

const homeQuerySchema = z.object({ region: z.coerce.number().int().positive().max(32767).optional() });

export async function discoverHome(
  deps: PublicDeps,
  params: URLSearchParams,
): Promise<ApiResult<DiscoveryHomeResult>> {
  const q = homeQuerySchema.safeParse({ region: params.get('region') || undefined });
  if (!q.success) return fail('VALIDATION');
  const raw = await deps.rpc('public_discover_home', { p_region_id: q.data.region ?? null });
  const parsed = discoveryHomeResultSchema.safeParse(raw);
  return parsed.success ? ok(parsed.data) : fail(rpcFailure(raw));
}

const busyQuerySchema = z.object({
  slugs: z.array(slugSchema).min(1).max(20),
  from: z.string().datetime({ offset: true }),
  to: z.string().datetime({ offset: true }),
});

export async function busyBatch(
  deps: PublicDeps,
  params: URLSearchParams,
): Promise<ApiResult<DiscoveryBusyBatchResult>> {
  const q = busyQuerySchema.safeParse({
    slugs: (params.get('slugs') ?? '').split(',').filter((s) => s !== ''),
    from: params.get('from') ?? undefined,
    to: params.get('to') ?? undefined,
  });
  if (!q.success) return fail('VALIDATION');
  const raw = await deps.rpc('public_get_busy_batch', {
    p_slugs: q.data.slugs,
    p_from: q.data.from,
    p_to: q.data.to,
  });
  const parsed = discoveryBusyBatchResultSchema.safeParse(raw);
  return parsed.success ? ok(parsed.data) : fail(rpcFailure(raw));
}
