import {
  discoveryBusyBatchResultSchema,
  pickDerivedWidth,
  publicMediaUrl,
  type DiscoveryCard,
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

// ---------------------------------------------------------------- trang /discover (docs/25 K1/K1a)
const catalogSchema = z.object({
  ok: z.literal(true),
  regions: z.array(z.object({ id: z.number().int(), slug: z.string(), name: z.string() })),
  categories: z.array(z.object({ id: z.number().int(), slug: z.string(), name: z.string() })),
});
export type DiscoverCatalog = z.infer<typeof catalogSchema>;

/** Thẻ đã gắn URL ảnh bìa (bản w480) để trang chỉ việc hiển thị. */
export type DiscoverCardView = DiscoveryCard & { coverUrl: string | null };
export type DiscoverGroupView = { kind: 'weekend' | 'category'; name?: string; items: DiscoverCardView[] };
export type DiscoverView = {
  catalog: DiscoverCatalog | null;
  /** `home` = chưa chọn khu vực/từ khoá → nhóm gợi ý; `search` = kết quả lọc. */
  mode: 'home' | 'search';
  groups: DiscoverGroupView[];
  cards: DiscoverCardView[];
  hasMore: boolean;
  /** true khi RPC lỗi: trang hiện câu lỗi + "Thử lại", KHÔNG bịa danh sách. */
  error: boolean;
};

/** `GET /api/public/catalog`: vùng, thể loại, phong cách đang bật (`public_list_catalog`). Lỗi → INTERNAL. */
const fullCatalogSchema = z.object({
  ok: z.literal(true),
  regions: z.array(z.object({ id: z.number().int(), slug: z.string(), name: z.string() })),
  categories: z.array(
    z.object({ id: z.number().int(), slug: z.string(), name: z.string(), iconKey: z.string().nullable().optional() }),
  ),
  styles: z.array(z.object({ id: z.number().int(), slug: z.string(), name: z.string() })),
});

export async function getPublicCatalog(deps: PublicDeps) {
  const raw = await deps.rpc('public_list_catalog', {});
  const parsed = fullCatalogSchema.safeParse(raw);
  if (!parsed.success) return fail('INTERNAL');
  const { regions, categories, styles } = parsed.data;
  return ok({ regions, categories, styles });
}

export async function getDiscoverCatalog(deps: PublicDeps): Promise<DiscoverCatalog | null> {
  const parsed = catalogSchema.safeParse(await deps.rpc('public_list_catalog', {}));
  return parsed.success ? parsed.data : null;
}

/**
 * Dữ liệu cho trang `/discover`: gọi thẳng các hàm service ở trên (cùng validate + RPC với route `/api/public/discover/*`).
 * Lỗi bất kỳ → `error: true` với danh sách rỗng (không dữ liệu mẫu, CLAUDE.md §3).
 */
export async function loadDiscoverView(
  deps: PublicDeps,
  input: Record<string, string | undefined>,
): Promise<DiscoverView> {
  const withCover = (card: DiscoveryCard): DiscoverCardView => ({
    ...card,
    coverUrl: card.cover ? publicMediaUrl(deps.storagePublicUrl, card.cover.mediaId, pickDerivedWidth(480)) : null,
  });
  const empty: DiscoverView = { catalog: null, mode: 'home', groups: [], cards: [], hasMore: false, error: false };
  try {
    const catalog = await getDiscoverCatalog(deps);
    const params = new URLSearchParams();
    for (const key of ['q', 'region', 'cat', 'sort']) {
      const v = input[key]?.trim();
      if (v) params.set(key, v);
    }
    if (!params.has('q') && !params.has('region')) {
      const home = await discoverHome(deps, new URLSearchParams());
      if (!home.ok) return { ...empty, catalog, error: true };
      const groups = home.data.groups
        .map((g) => ({ kind: g.kind, ...(g.name ? { name: g.name } : {}), items: g.items.map(withCover) }))
        .filter((g) => g.items.length > 0);
      return { ...empty, catalog, groups, error: catalog === null };
    }
    const res = await searchPhotographers(deps, params);
    if (!res.ok) return { ...empty, catalog, mode: 'search', error: true };
    return { ...empty, catalog, mode: 'search', cards: res.data.items.map(withCover), hasMore: res.data.hasMore };
  } catch {
    return { ...empty, error: true };
  }
}
