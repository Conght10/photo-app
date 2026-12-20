import type { LocalDate } from '@shotbook/shared';
import {
  activeFilterCount,
  availabilityLabel,
  budgetError,
  buildRequest,
  checkQuery,
  clearFilters,
  dateInRange,
  emptyFilters,
  filtersToParams,
  paramsToFilters,
  retryHours,
  toggleCategory,
} from './discover-filters';

const d = (s: string) => s as LocalDate;

describe('discover filters', () => {
  it('toggleCategory keeps at most 4', () => {
    expect(toggleCategory([1, 2, 3, 4], 5)).toEqual([1, 2, 3, 4]);
    expect(toggleCategory([1, 2], 2)).toEqual([1]);
    expect(toggleCategory([1], 3)).toEqual([1, 3]);
  });

  it('budgetError validates range and order', () => {
    expect(budgetError(null, null)).toBeNull();
    expect(budgetError(1, 2)).toBeNull();
    expect(budgetError(5, 1)).not.toBeNull();
    expect(budgetError(-1, null)).not.toBeNull();
    expect(budgetError(null, 2_000_000_000)).not.toBeNull();
  });

  it('dateInRange is 0..60 days from today', () => {
    expect(dateInRange(d('2026-12-19'), d('2026-12-19'))).toBe(true);
    expect(dateInRange(d('2027-02-17'), d('2026-12-19'))).toBe(true);
    expect(dateInRange(d('2027-02-18'), d('2026-12-19'))).toBe(false);
    expect(dateInRange(d('2026-12-18'), d('2026-12-19'))).toBe(false);
  });

  it('checkQuery trims and enforces 2..60', () => {
    expect(checkQuery('  ')).toEqual({ kind: 'none' });
    expect(checkQuery('a')).toEqual({ kind: 'invalid' });
    expect(checkQuery(' ha ')).toEqual({ kind: 'ok', value: 'ha' });
    expect(checkQuery('x'.repeat(61))).toEqual({ kind: 'invalid' });
  });

  it('buildRequest needs region or query and is invalid on bad budget', () => {
    expect(buildRequest(emptyFilters())).toBeNull();
    expect(buildRequest(emptyFilters(1))).toMatchObject({ regionId: 1, limit: 12 });
    expect(buildRequest(emptyFilters(), { query: 'ha' })).toMatchObject({ query: 'ha' });
    expect(buildRequest({ ...emptyFilters(1), budgetMin: 9, budgetMax: 1 })).toBeNull();
    expect(buildRequest(emptyFilters(1), { limit: 50 })?.limit).toBe(20);
  });

  it('clearFilters keeps the region; count ignores region', () => {
    const f = { ...emptyFilters(2), categoryIds: [1], budgetMax: 5 };
    expect(activeFilterCount(f)).toBe(2);
    expect(clearFilters(f)).toEqual(emptyFilters(2));
  });

  it('params round trip and ignore garbage', () => {
    const f = { ...emptyFilters(1), date: d('2026-12-20'), budgetMin: 1, categoryIds: [1, 2] };
    const p = filtersToParams(f, 'ha', 'price_asc');
    expect(paramsToFilters(p)).toEqual({ filters: f, query: 'ha', sort: 'price_asc' });
    expect(paramsToFilters({ region: 'x', cats: 'a,3', sort: 'zzz', date: 'bad' })).toEqual({
      filters: { ...emptyFilters(), categoryIds: [3] },
      query: '',
      sort: 'soonest',
    });
  });

  it('availabilityLabel is absent without free dates', () => {
    expect(availabilityLabel({ freeDates: [] })).toBeUndefined();
    expect(availabilityLabel({ freeDates: [d('2026-12-19')] })).toEqual(expect.any(String));
  });

  it('retryHours rounds up, min 1', () => {
    expect(retryHours({ retryAfterSec: 3601 })).toBe(2);
    expect(retryHours({ retryAfterSec: 5 })).toBe(1);
  });
});
