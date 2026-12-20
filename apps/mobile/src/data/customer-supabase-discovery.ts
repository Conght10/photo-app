import {
  computeSlots,
  customerDeletionPreviewSchema,
  customerDeletionResultSchema,
  customerExportSchema,
  addDays,
  discoveryBusyBatchResultSchema,
  discoveryHomeResultSchema,
  discoverySearchResultSchema,
  epochToLocalDate,
  slugSchema,
  type Database,
  type DiscoveryBusyBatchResult,
  type LocalDate,
} from '@shotbook/shared';
import { z } from 'zod';
import { NETWORK, parseRpcResult } from './customer-mappers';
import { get, type PublicApi } from './customer-public-web';
import type {
  CustomerDiscoveryRepository,
  DiscoveryCard,
  MediaPage,
  SearchCursor,
  SearchRequest,
} from './customer-discovery-types';
import type { CustomerResult } from './customer-types';

type RpcName = keyof Database['public']['Functions'];
type Call = <T>(
  fn: RpcName,
  args: Record<string, unknown>,
  parse: (data: unknown) => CustomerResult<T>,
) => Promise<CustomerResult<T>>;

export type DiscoveryDeps = {
  call: Call;
  web: PublicApi;
  /** Có phiên (kể cả ẩn danh) → RPC `customer_*`; guest → API web `/api/public/discover/*`. */
  hasSession: () => Promise<boolean>;
  /** Đường dẫn trong bucket `portfolio-public` → URL công khai. */
  mediaUrl: (path: string) => string;
  /** Tô tim: slug đã lưu (lỗi → coi như chưa lưu). */
  getSavedIds: () => Promise<CustomerResult<string[]>>;
  now: () => Date;
};

const TZ = 'Asia/Ho_Chi_Minh';
const BUSY_DAYS = 7;
const BUSY_BATCH_MAX = 20;
const invalid: CustomerResult<never> = { ok: false, error: 'VALIDATION' };
const MEDIA_PAGE_MAX = 24;

/** `GET /api/public/catalog` (cùng `public_list_catalog`; RPC chỉ cấp service_role nên cả guest lẫn đã đăng nhập đi qua web). */
const catalogBody = z.object({
  regions: z.array(z.object({ id: z.number().int(), name: z.string() })),
  categories: z.array(z.object({ id: z.number().int(), slug: z.string(), name: z.string() })),
  styles: z.array(z.object({ id: z.number().int(), slug: z.string(), name: z.string() })),
});
/** `GET /api/public/profile/:slug/media`. */
const mediaBody = z.object({
  items: z.array(
    z.object({
      id: z.string(),
      url: z.string(),
      thumbUrl: z.string(),
      categoryId: z.number().int().nullable().optional(),
      width: z.number().int().nullable().optional(),
      height: z.number().int().nullable().optional(),
    }),
  ),
  nextCursor: z.number().int().nonnegative().nullable().optional(),
});
const profileCategoriesBody = z.union([
  z.object({ kind: z.literal('redirect') }),
  z.object({
    kind: z.literal('profile'),
    profile: z.object({
      categories: z.array(z.object({ id: z.number().int(), name: z.string() })).optional(),
    }),
  }),
]);

type ServerCard = z.infer<typeof discoverySearchResultSchema>['items'][number];

/**
 * Khám phá · xoá/xuất dữ liệu qua RPC `customer_*` (migration 20261220000002/06). `freeDates` = ngày CÓ giờ trống thật
 * trong 7 ngày tới, tính bằng `computeSlots` trên `customer_get_busy_batch` (BR-02), không tin `nextFreeDate`.
 * `getCatalog`/`getMedia`: RPC `public_*` chỉ cấp `service_role` và chưa có `customer_*` tương đương → mọi khách (cả đã đăng nhập)
 * gọi route web `/api/public/catalog` và `/api/public/profile/:slug/media` (cursor = vị trí bắt đầu, dạng chuỗi).
 */
export function createSupabaseDiscovery(d: DiscoveryDeps): CustomerDiscoveryRepository {
  /** Thể loại của thợ (chip lọc ảnh): lấy từ hồ sơ công khai, nhớ theo slug để đổi bộ lọc không gọi lại. */
  const categoriesCache = new Map<string, MediaPage['categories']>();
  async function photographerCategories(slug: string): Promise<MediaPage['categories']> {
    const hit = categoriesCache.get(slug);
    if (hit) return hit;
    const raw = await get(d.web, `/api/public/profile/${encodeURIComponent(slug)}`);
    if (!raw.ok) return [];
    const p = profileCategoriesBody.safeParse(raw.value);
    if (!p.success || p.data.kind !== 'profile') return [];
    const list = (p.data.profile.categories ?? []).map((c) => ({ id: c.id, name: c.name }));
    categoriesCache.set(slug, list);
    return list;
  }

  async function rawBusy(
    slugs: string[],
    from: string,
    to: string,
    session: boolean,
  ): Promise<CustomerResult<DiscoveryBusyBatchResult['items']>> {
    if (session) {
      return d.call(
        'customer_get_busy_batch',
        { p_slugs: slugs, p_from: from, p_to: to },
        (r) => parseRpcResult(r, discoveryBusyBatchResultSchema, (v) => v.items),
      );
    }
    const q = `slugs=${encodeURIComponent(slugs.join(','))}&from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;
    const raw = await get(d.web, `/api/public/discover/busy?${q}`);
    if (!raw.ok) return raw;
    const p = discoveryBusyBatchResultSchema.safeParse(raw.value);
    return p.success ? { ok: true, value: p.data.items } : NETWORK;
  }

  /** Lỗi lấy lịch bận → chip "Trống …" không hiện (mảng rỗng), không chặn danh sách. */
  async function freeDatesBySlug(
    slugs: string[],
    session: boolean,
  ): Promise<Map<string, LocalDate[]>> {
    const out = new Map<string, LocalDate[]>();
    if (slugs.length === 0) return out;
    const now = d.now();
    const today = epochToLocalDate(now.getTime(), TZ);
    const toDate = addDays(today, BUSY_DAYS - 1);
    const from = new Date(now.getTime() - 86_400_000).toISOString();
    const to = new Date(now.getTime() + (BUSY_DAYS + 1) * 86_400_000).toISOString();
    const r = await rawBusy(slugs.slice(0, BUSY_BATCH_MAX), from, to, session);
    if (!r.ok) return out;
    for (const it of r.value) {
      try {
        const range = (x: { startsAt: string; endsAt: string }) => ({
          startsAt: new Date(x.startsAt),
          endsAt: new Date(x.endsAt),
        });
        const byDate = computeSlots({
          timeZone: it.timeZone,
          rules: it.rules,
          timeOff: it.timeOff.map(range),
          busy: it.busy.map(range),
          durationMin: it.minDurationMin ?? 60,
          bufferMin: it.bufferMin,
          minNoticeHours: it.minNoticeHours,
          now,
          fromDate: today,
          toDate,
        });
        out.set(
          it.slug,
          Object.keys(byDate)
            .filter((k) => (byDate[k as LocalDate]?.length ?? 0) > 0)
            .sort() as LocalDate[],
        );
      } catch {
        // thợ này lỗi dữ liệu → bỏ chip, không ảnh hưởng thợ khác
      }
    }
    return out;
  }

  const mapCard = (c: ServerCard, free: Map<string, LocalDate[]>, saved: Set<string>): DiscoveryCard => ({
    slug: c.slug,
    displayName: c.displayName,
    tagline: c.tagline ?? null,
    avatarUrl: c.avatar ? d.mediaUrl(`${c.avatar.mediaId}/w480.webp`) : null,
    coverUrl: c.cover ? d.mediaUrl(`${c.cover.mediaId}/w480.webp`) : null,
    // Server chỉ trả tên vùng (không id); UI chỉ dùng `name`.
    regions: (c.regions ?? []).map((name) => ({ id: 0, name })),
    categories: (c.categories ?? []).map((slug, i) => ({ slug, name: c.categoryNames?.[i] ?? slug })),
    styles: (c.styles ?? []).map((s) => ({ slug: s, name: s })),
    minPriceVnd: c.minPriceVnd ?? null,
    verified: c.verified ?? false,
    rating: { score: c.rating?.avg ?? null, count: c.rating?.count ?? 0 },
    nextFreeDate: (c.nextFreeDate as LocalDate | undefined) ?? null,
    freeDates: free.get(c.slug) ?? [],
    saved: saved.has(c.slug),
  });

  async function decorate(items: ServerCard[], session: boolean): Promise<DiscoveryCard[]> {
    const [free, ids] = await Promise.all([
      freeDatesBySlug(
        items.map((i) => i.slug),
        session,
      ),
      session ? d.getSavedIds() : Promise.resolve(null),
    ]);
    const saved = new Set(ids?.ok ? ids.value : []);
    return items.map((c) => mapCard(c, free, saved));
  }

  const searchParams = (r: SearchRequest) => ({
    q: r.query?.trim() || undefined,
    region: r.regionId,
    cat: r.categoryIds,
    date: r.date,
    min: r.budgetMin,
    max: r.budgetMax,
    limit: r.limit ?? 12,
    sort: r.sort ?? 'soonest',
    count: r.withCount ?? false,
    cursor: r.cursor ?? undefined,
  });

  return {
    async getCatalog() {
      const raw = await get(d.web, '/api/public/catalog');
      if (!raw.ok) return raw;
      const p = catalogBody.safeParse(raw.value);
      if (!p.success) return NETWORK;
      return {
        ok: true,
        value: {
          regions: p.data.regions,
          categories: p.data.categories.map((c) => ({ ...c, photoUrl: null })),
          styles: p.data.styles,
        },
      };
    },

    async getMedia({ slug, categoryId, cursor, limit = MEDIA_PAGE_MAX }) {
      if (!slugSchema.safeParse(slug).success) return { ok: false, error: 'NOT_FOUND' };
      const start = cursor ? Number(cursor) : 0;
      if (!Number.isInteger(start) || start < 0) return invalid;
      if (!Number.isInteger(limit) || limit < 1 || limit > MEDIA_PAGE_MAX) return invalid;
      const qs = new URLSearchParams();
      if (start > 0) qs.set('cursor', String(start));
      if (categoryId) qs.set('category', String(categoryId));
      const q = qs.toString();
      const [raw, categories] = await Promise.all([
        get(d.web, `/api/public/profile/${encodeURIComponent(slug)}/media${q ? `?${q}` : ''}`),
        photographerCategories(slug),
      ]);
      if (!raw.ok) return raw;
      const p = mediaBody.safeParse(raw.value);
      if (!p.success) return NETWORK;
      return {
        ok: true,
        value: {
          items: p.data.items.map((m) => ({
            id: m.id,
            url: m.url,
            thumbUrl: m.thumbUrl,
            categoryId: m.categoryId ?? null,
            width: m.width ?? null,
            height: m.height ?? null,
          })),
          nextCursor: p.data.nextCursor == null ? null : String(p.data.nextCursor),
          categories,
        },
      };
    },

    async searchPhotographers(request) {
      const p = searchParams(request);
      const q = p.q;
      if (q !== undefined && (q.length < 2 || q.length > 60)) return invalid;
      if (q === undefined && p.region === undefined) return invalid;
      if (p.cat && (p.cat.length < 1 || p.cat.length > 4)) return invalid;
      if (p.min !== undefined && p.max !== undefined && p.min > p.max) return invalid;
      if (p.limit < 1 || p.limit > 20) return invalid;
      const session = await d.hasSession();
      let page: CustomerResult<z.infer<typeof discoverySearchResultSchema>>;
      if (session) {
        page = await d.call(
          'customer_search_photographers',
          {
            p_query: q ?? null,
            p_region_id: p.region ?? null,
            p_category_ids: p.cat ?? null,
            p_date: p.date ?? null,
            p_budget_min: p.min ?? null,
            p_budget_max: p.max ?? null,
            p_cursor: p.cursor ?? null,
            p_limit: p.limit,
            p_sort: p.sort,
            p_with_count: p.count,
          },
          (r) => parseRpcResult(r, discoverySearchResultSchema, (v) => v),
        );
      } else {
        const qs = new URLSearchParams();
        if (q) qs.set('q', q);
        if (p.region !== undefined) qs.set('region', String(p.region));
        for (const c of p.cat ?? []) qs.append('cat', String(c));
        if (p.date) qs.set('date', p.date);
        if (p.min !== undefined) qs.set('min', String(p.min));
        if (p.max !== undefined) qs.set('max', String(p.max));
        qs.set('limit', String(p.limit));
        qs.set('sort', p.sort);
        if (p.count) qs.set('count', 'true');
        if (p.cursor) qs.set('cursor', JSON.stringify(p.cursor));
        const raw = await get(d.web, `/api/public/discover/search?${qs.toString()}`);
        if (!raw.ok) return raw;
        const parsed = discoverySearchResultSchema.safeParse(raw.value);
        page = parsed.success ? { ok: true, value: parsed.data } : NETWORK;
      }
      if (!page.ok) return page;
      const v = page.value;
      return {
        ok: true,
        value: {
          items: await decorate(v.items, session),
          nextCursor: (v.nextCursor as SearchCursor | undefined) ?? null,
          hasMore: v.hasMore,
          rankingVersion: v.rankingVersion,
          ...(v.totalCount !== undefined ? { totalCount: v.totalCount } : {}),
          ...(v.totalCapped !== undefined ? { totalCapped: v.totalCapped } : {}),
        },
      };
    },

    async getDiscoverHome(regionId) {
      const session = await d.hasSession();
      let home: CustomerResult<z.infer<typeof discoveryHomeResultSchema>>;
      if (session) {
        home = await d.call('customer_discover_home', { p_region_id: regionId }, (r) =>
          parseRpcResult(r, discoveryHomeResultSchema, (v) => v),
        );
      } else {
        const raw = await get(
          d.web,
          `/api/public/discover/home${regionId === null ? '' : `?region=${regionId}`}`,
        );
        if (!raw.ok) return raw;
        const parsed = discoveryHomeResultSchema.safeParse(raw.value);
        home = parsed.success ? { ok: true, value: parsed.data } : NETWORK;
      }
      if (!home.ok) return home;
      const weekend = home.value.groups.find((g) => g.kind === 'weekend');
      return {
        ok: true,
        value: { freeThisWeekend: await decorate((weekend?.items ?? []).slice(0, 8), session) },
      };
    },

    getDeletionPreview: () =>
      d.call('customer_get_deletion_preview', {}, (r) =>
        parseRpcResult(r, customerDeletionPreviewSchema, (v) => ({
          upcoming: v.upcoming,
          reviewCount: v.reviewCount,
          savedCount: v.savedCount,
          blockedByActiveBookings: v.blockedByActiveBookings,
          isOwner: v.isOwner,
        })),
      ),

    requestAccountDeletion: (keepReviews) =>
      d.call('customer_request_account_deletion', { p_keep_reviews: keepReviews }, (r) =>
        parseRpcResult(r, customerDeletionResultSchema, () => undefined),
      ),

    exportMyData: () =>
      d.call('customer_export_my_data', {}, (r) =>
        parseRpcResult(r, customerExportSchema, (v) => ({
          exportedAt: v.exportedAt,
          data: v.data,
          truncated: v.truncated,
        })),
      ),
  };
}

