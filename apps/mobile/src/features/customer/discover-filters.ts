import { diffDays, type LocalDate } from '@shotbook/shared';
import type {
  DiscoveryCard,
  SearchCursor,
  SearchRequest,
  SearchSort,
} from '@/data/customer-discovery-types';
import type { CustomerFailure } from '@/data/customer-types';
import { weekdayShort } from '@/lib/datetime';
import { discoveryStrings } from './discovery-strings';

export const MAX_CATEGORIES = 4;
export const MAX_BUDGET_VND = 1_000_000_000;
export const MAX_DATE_AHEAD_DAYS = 60;
export const MAX_PAGES = 10;
export const PAGE_SIZE = 12;
export const MIN_QUERY = 2;
export const MAX_QUERY = 60;

export type DiscoverFilters = {
  regionId: number | null;
  date: LocalDate | null;
  budgetMin: number | null;
  budgetMax: number | null;
  categoryIds: number[];
};

export const emptyFilters = (regionId: number | null = null): DiscoverFilters => ({
  regionId,
  date: null,
  budgetMin: null,
  budgetMax: null,
  categoryIds: [],
});

/** Chỉ tính bộ lọc ngoài khu vực (khu vực bắt buộc, "Xoá lọc" không bỏ khu vực). */
export const activeFilterCount = (f: DiscoverFilters): number =>
  (f.date ? 1 : 0) +
  (f.budgetMin !== null || f.budgetMax !== null ? 1 : 0) +
  (f.categoryIds.length > 0 ? 1 : 0);

export const clearFilters = (f: DiscoverFilters): DiscoverFilters => emptyFilters(f.regionId);

/** Tối đa 4 thể loại (K1b); chọn quá thì giữ nguyên. */
export function toggleCategory(ids: readonly number[], id: number): number[] {
  if (ids.includes(id)) return ids.filter((x) => x !== id);
  return ids.length >= MAX_CATEGORIES ? [...ids] : [...ids, id];
}

/** Mức ngân sách: 0 ≤ min ≤ max ≤ 1e9, số nguyên (đồng). */
export function budgetError(min: number | null, max: number | null): string | null {
  const bad = (v: number | null) =>
    v !== null && (!Number.isInteger(v) || v < 0 || v > MAX_BUDGET_VND);
  if (bad(min) || bad(max)) return discoveryStrings.filter.budgetRange;
  if (min !== null && max !== null && min > max) return discoveryStrings.filter.budgetError;
  return null;
}

/** Ngày chụp phải nằm trong 60 ngày tới. */
export const dateInRange = (date: LocalDate, today: LocalDate): boolean => {
  const d = diffDays(today, date);
  return d >= 0 && d <= MAX_DATE_AHEAD_DAYS;
};

export type QueryCheck = { kind: 'none' } | { kind: 'ok'; value: string } | { kind: 'invalid' };

/** Từ khoá 2–60 ký tự sau khi cắt khoảng trắng; rỗng = không tìm theo tên. */
export function checkQuery(raw: string): QueryCheck {
  const q = raw.trim();
  if (q === '') return { kind: 'none' };
  return q.length >= MIN_QUERY && q.length <= MAX_QUERY
    ? { kind: 'ok', value: q }
    : { kind: 'invalid' };
}

/** Không có từ khoá thì bắt buộc có khu vực (docs/25 K1a). */
export function buildRequest(
  filters: DiscoverFilters,
  opts: {
    query?: string;
    sort?: SearchSort;
    cursor?: SearchCursor | null;
    limit?: number;
    withCount?: boolean;
  } = {},
): SearchRequest | null {
  const q = checkQuery(opts.query ?? '');
  if (q.kind === 'invalid') return null;
  if (q.kind === 'none' && filters.regionId === null) return null;
  if (budgetError(filters.budgetMin, filters.budgetMax)) return null;
  return {
    ...(q.kind === 'ok' ? { query: q.value } : {}),
    ...(filters.regionId !== null ? { regionId: filters.regionId } : {}),
    ...(filters.categoryIds.length ? { categoryIds: filters.categoryIds } : {}),
    ...(filters.date ? { date: filters.date } : {}),
    ...(filters.budgetMin !== null ? { budgetMin: filters.budgetMin } : {}),
    ...(filters.budgetMax !== null ? { budgetMax: filters.budgetMax } : {}),
    ...(opts.cursor ? { cursor: opts.cursor } : {}),
    limit: Math.min(opts.limit ?? PAGE_SIZE, 20),
    sort: opts.sort ?? 'soonest',
    ...(opts.withCount ? { withCount: true } : {}),
  };
}

/** "Trống T7, CN" chỉ khi có ngày trống thật trong 7 ngày tới; không thì không hiện chip. */
export function availabilityLabel(card: Pick<DiscoveryCard, 'freeDates'>): string | undefined {
  if (card.freeDates.length === 0) return undefined;
  const days = [...card.freeDates].sort().map((d) => weekdayShort(d));
  return discoveryStrings.discover.freeDays(days.join(', '));
}

/** Gói chuỗi tham số route ↔ bộ lọc (K1 → K1a). Giá trị lạ bị bỏ, không ném lỗi. */
export function filtersToParams(
  f: DiscoverFilters,
  query: string,
  sort: SearchSort,
): Record<string, string> {
  const p: Record<string, string> = { sort };
  if (query) p.q = query;
  if (f.regionId !== null) p.region = String(f.regionId);
  if (f.date) p.date = f.date;
  if (f.budgetMin !== null) p.min = String(f.budgetMin);
  if (f.budgetMax !== null) p.max = String(f.budgetMax);
  if (f.categoryIds.length) p.cats = f.categoryIds.join(',');
  return p;
}

const toInt = (v: string | undefined): number | null => {
  if (!v || !/^\d+$/.test(v)) return null;
  return Number(v);
};

export function paramsToFilters(p: Record<string, string | undefined>): {
  filters: DiscoverFilters;
  query: string;
  sort: SearchSort;
} {
  const sort: SearchSort = p.sort === 'price_asc' || p.sort === 'price_desc' ? p.sort : 'soonest';
  const cats = (p.cats ?? '')
    .split(',')
    .map((x) => toInt(x))
    .filter((x): x is number => x !== null)
    .slice(0, MAX_CATEGORIES);
  return {
    sort,
    query: (p.q ?? '').slice(0, MAX_QUERY),
    filters: {
      regionId: toInt(p.region),
      date: p.date && /^\d{4}-\d{2}-\d{2}$/.test(p.date) ? (p.date as LocalDate) : null,
      budgetMin: toInt(p.min),
      budgetMax: toInt(p.max),
      categoryIds: cats,
    },
  };
}

/** `RATE_LIMITED` của xuất dữ liệu: làm tròn lên số giờ còn phải đợi (tối thiểu 1). */
export const retryHours = (f: Pick<CustomerFailure, 'retryAfterSec'>): number =>
  Math.max(1, Math.ceil((f.retryAfterSec ?? 86_400) / 3600));
