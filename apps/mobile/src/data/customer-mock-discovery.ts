import { addDays, diffDays, epochToLocalDate, type LocalDate } from '@shotbook/shared';
import {
  MOCK_NO_PHOTO_SLUG,
  mockCatalog,
  mockPhotographers,
  type MockPhotographer,
} from './customer-mock-discovery-data';
import type {
  CustomerDiscoveryRepository,
  DiscoveryCard,
  PublicMediaItem,
  SearchCursor,
} from './customer-discovery-types';
import type { CustomerFailure, CustomerResult } from './customer-types';
import type { Stored } from './customer-mock-helpers';

const TZ = 'Asia/Ho_Chi_Minh';
const DAY = 86_400_000;
const COUNT_CAP = 200;
export const MOCK_ERROR_QUERY = 'loi-mang';

const fail = (error: CustomerFailure['error'], extra: Omit<CustomerFailure, 'error'> = {}) =>
  ({ ok: false, error, ...extra }) as const;
const ok = <T>(value: T): CustomerResult<T> => ({ ok: true, value });

type Ctx = {
  now: () => Date;
  hasProfile: () => boolean;
  isOwner: () => boolean;
  bookings: () => Stored[];
  isSaved: (slug: string) => boolean;
  savedCount: () => number;
  reviewCount: () => number;
  /** Xoá hồ sơ mock sau khi xoá tài khoản. */
  onDeleted: () => void;
};

/** Phần Khám phá / ảnh mẫu / xoá & xuất dữ liệu của mock (docs/28 §4.2–4.3, §5.3, §8). */
export function createDiscoveryMock(ctx: Ctx) {
  let exportedAt = 0;
  let reauthed = true;
  let failNext = false;
  const today = (): LocalDate => epochToLocalDate(ctx.now().getTime(), TZ);

  const cardOf = (p: MockPhotographer): DiscoveryCard => {
    const t = today();
    const freeDates = p.freeOffsets.filter((o) => o <= 6).map((o) => addDays(t, o));
    const first = p.freeOffsets[0];
    return {
      slug: p.slug,
      displayName: p.displayName,
      tagline: p.tagline,
      avatarUrl: null,
      coverUrl: null,
      regions: mockCatalog.regions.filter((r) => p.regionIds.includes(r.id)),
      categories: mockCatalog.categories
        .filter((c) => p.categoryIds.includes(c.id))
        .map((c) => ({ slug: c.slug, name: c.name })),
      styles: [],
      minPriceVnd: p.prices.length ? Math.min(...p.prices) : null,
      verified: p.verified,
      rating: p.rating,
      nextFreeDate: first === undefined ? null : addDays(t, first),
      freeDates,
      saved: ctx.isSaved(p.slug),
    };
  };

  const upcoming = (status: string) =>
    ctx.bookings().filter((b) => b.status === status && Date.parse(b.endsAt) > ctx.now().getTime())
      .length;

  const repo: CustomerDiscoveryRepository = {
    async getCatalog() {
      return ok(mockCatalog);
    },
    async searchPhotographers(req) {
      const q = req.query?.trim() ?? '';
      if (q && (q.length < 2 || q.length > 60)) return fail('VALIDATION');
      if (!q && req.regionId === undefined) return fail('VALIDATION');
      if (req.categoryIds && (req.categoryIds.length < 1 || req.categoryIds.length > 4))
        return fail('VALIDATION');
      const lo = req.budgetMin ?? 0;
      const hi = req.budgetMax ?? 1_000_000_000;
      if (lo < 0 || hi > 1_000_000_000 || lo > hi) return fail('VALIDATION');
      const limit = Math.min(Math.max(req.limit ?? 12, 1), 20);
      const t = today();
      let offset: number | null = null;
      if (req.date) {
        offset = diffDays(req.date, t);
        if (offset < 0 || offset > 60) return fail('VALIDATION');
      }
      if (q === MOCK_ERROR_QUERY || failNext) {
        failNext = false;
        return fail('NETWORK');
      }

      let rows = mockPhotographers.filter((p) => {
        if (q && !`${p.displayName} ${p.tagline ?? ''}`.toLowerCase().includes(q.toLowerCase()))
          return false;
        if (req.regionId !== undefined && !p.regionIds.includes(req.regionId)) return false;
        if (req.categoryIds?.length && !req.categoryIds.some((c) => p.categoryIds.includes(c)))
          return false;
        if (offset !== null && !p.freeOffsets.includes(offset)) return false;
        if (req.budgetMin !== undefined || req.budgetMax !== undefined)
          return p.prices.some((v) => v >= lo && v <= hi);
        return true;
      });
      const sort = req.sort ?? 'soonest';
      const minPrice = (p: MockPhotographer) => (p.prices.length ? Math.min(...p.prices) : Infinity);
      rows = [...rows].sort((a, b) => {
        if (sort === 'price_asc') return minPrice(a) - minPrice(b);
        if (sort === 'price_desc') return minPrice(b) - minPrice(a);
        return (a.freeOffsets[0] ?? Infinity) - (b.freeOffsets[0] ?? Infinity);
      });
      const start = Number(req.cursor?.o ?? 0);
      const slice = rows.slice(start, start + limit);
      const hasMore = start + limit < rows.length;
      const nextCursor: SearchCursor | null = hasMore ? { o: start + limit, s: sort } : null;
      return ok({
        items: slice.map(cardOf),
        nextCursor,
        hasMore,
        rankingVersion: 'mock-1',
        ...(req.withCount
          ? { totalCount: Math.min(rows.length, COUNT_CAP), totalCapped: rows.length > COUNT_CAP }
          : {}),
      });
    },
    async getDiscoverHome(regionId) {
      const t = today();
      const items = mockPhotographers
        .filter((p) => regionId === null || p.regionIds.includes(regionId))
        .filter((p) =>
          p.freeOffsets.some((o) => {
            const wd = new Date(Date.parse(`${addDays(t, o)}T00:00:00Z`)).getUTCDay();
            return o <= 6 && (wd === 6 || wd === 0);
          }),
        )
        .slice(0, 8)
        .map(cardOf);
      return ok({ freeThisWeekend: items });
    },
    async getMedia({ slug, categoryId, cursor, limit = 24 }) {
      const p = mockPhotographers.find((x) => x.slug === slug);
      if (!p) return fail('NOT_FOUND');
      const cap = Math.min(Math.max(limit, 1), 24);
      const all: PublicMediaItem[] = Array.from({ length: p.photoCount }, (_, i) => ({
        id: `mock-media-${slug}-${i + 1}`,
        url: `https://example.invalid/${slug}/${i + 1}.jpg`,
        thumbUrl: `https://example.invalid/${slug}/${i + 1}-t.jpg`,
        categoryId: p.categoryIds[i % p.categoryIds.length] ?? null,
        width: 1200,
        height: 1600,
      }));
      const rows = categoryId ? all.filter((m) => m.categoryId === categoryId) : all;
      const start = cursor ? Number(cursor) : 0;
      const items = rows.slice(start, start + cap);
      return ok({
        items,
        nextCursor: start + cap < rows.length ? String(start + cap) : null,
        categories: mockCatalog.categories
          .filter((c) => all.some((m) => m.categoryId === c.id))
          .map((c) => ({ id: c.id, name: c.name })),
      });
    },
    async getDeletionPreview() {
      if (!ctx.hasProfile()) return fail('ACCOUNT_REQUIRED');
      return ok({
        upcoming: {
          awaitingDeposit: upcoming('awaiting_deposit'),
          pendingConfirmation: upcoming('pending_confirmation'),
          confirmed: upcoming('confirmed'),
        },
        reviewCount: ctx.reviewCount(),
        savedCount: ctx.savedCount(),
        blockedByActiveBookings: upcoming('confirmed') > 0,
        isOwner: ctx.isOwner(),
      });
    },
    async requestAccountDeletion() {
      if (!ctx.hasProfile()) return fail('ACCOUNT_REQUIRED');
      if (!reauthed) return fail('REAUTH_REQUIRED');
      if (upcoming('confirmed') > 0) return fail('ACTIVE_BOOKINGS');
      ctx.onDeleted();
      return ok(undefined);
    },
    async exportMyData() {
      if (!ctx.hasProfile()) return fail('ACCOUNT_REQUIRED');
      if (!reauthed) return fail('REAUTH_REQUIRED');
      const t = ctx.now().getTime();
      if (exportedAt && t - exportedAt < DAY)
        return fail('RATE_LIMITED', { retryAfterSec: Math.ceil((DAY - (t - exportedAt)) / 1000) });
      exportedAt = t;
      return ok({
        exportedAt: ctx.now().toISOString(),
        data: { profile: {}, bookings: [], reviews: [], saved: [] },
        truncated: false,
      });
    },
  };

  return {
    repo,
    /** Test: bắt buộc xác thực lại (BR-12) hay không. */
    setReauthed: (v: boolean) => {
      reauthed = v;
    },
    /** Test: lần tìm kiếm kế tiếp lỗi mạng. */
    failNextSearch: () => {
      failNext = true;
    },
    reset() {
      exportedAt = 0;
      reauthed = true;
      failNext = false;
    },
  };
}

export { MOCK_NO_PHOTO_SLUG };
