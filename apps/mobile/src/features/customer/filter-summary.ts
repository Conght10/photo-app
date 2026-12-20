import type { Catalog } from '@/data/customer-discovery-types';
import { discoveryStrings } from './discovery-strings';
import type { DiscoverFilters } from './discover-filters';

/** Chuỗi tóm tắt bộ lọc cho ô lọc / chip: ngân sách, tên thể loại đã chọn. */
export function filterSummary(
  f: DiscoverFilters,
  catalog: Catalog | null,
): { budget: string | null; categories: string | null } {
  const b = discoveryStrings.filter.budgetValue(f.budgetMin, f.budgetMax);
  const names = (catalog?.categories ?? [])
    .filter((c) => f.categoryIds.includes(c.id))
    .map((c) => c.name);
  return {
    budget: b === '' ? null : b,
    categories: f.categoryIds.length === 0 ? null : names.join(', ') || null,
  };
}
