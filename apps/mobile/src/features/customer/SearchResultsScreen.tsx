// UI: K1a — kết quả tìm kiếm (T8). Không hiện tổng số; phân trang theo con trỏ, tối đa 10 trang.
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { SearchSort } from '@/data/customer-discovery-types';
import { formatDayShort } from '@/lib/datetime';
import { Button } from '@/ui/Button';
import { FilterChips } from '@/ui/FilterChips';
import { FilterIcon } from '@/ui/icons';
import { Screen } from '@/ui/Screen';
import { SearchField } from '@/ui/SearchField';
import { Text } from 'react-native';
import { color, spacing, text } from '@/ui/tokens';
import { FilterSheet } from './FilterSheet';
import { ResultsBody } from './ResultsBody';
import { SortRow } from './SortRow';
import {
  activeFilterCount,
  buildRequest,
  checkQuery,
  clearFilters,
  paramsToFilters,
  type DiscoverFilters,
} from './discover-filters';
import { discoveryStrings } from './discovery-strings';
import { filterSummary } from './filter-summary';
import { todayLocal, useCatalog } from './use-catalog';
import { useSearchPages } from './use-search-pages';

const r = discoveryStrings.results;
const DEBOUNCE_MS = 400;

type ChipKey = 'region' | 'date' | 'budget' | 'categories';

export function SearchResultsScreen() {
  const params = useLocalSearchParams<Record<string, string>>();
  const initial = paramsToFilters(params);
  const { catalog, failed, reload } = useCatalog();
  const [filters, setFilters] = useState<DiscoverFilters>(initial.filters);
  const [sort, setSort] = useState<SearchSort>(initial.sort);
  const [input, setInput] = useState(initial.query);
  const [query, setQuery] = useState(initial.query);
  const [sheet, setSheet] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setQuery(input), DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [input]);

  const q = checkQuery(query);
  const request = buildRequest(filters, { query: q.kind === 'ok' ? q.value : '', sort });
  const { view, more, reload: reloadList } = useSearchPages(request);
  const region = catalog?.regions.find((x) => x.id === filters.regionId) ?? null;
  const summary = filterSummary(filters, catalog);
  const needInput = request === null && q.kind !== 'invalid';

  const chips: { value: ChipKey; label: string }[] = [
    ...(region ? [{ value: 'region' as const, label: r.regionChip(region.name) }] : []),
    ...(filters.date ? [{ value: 'date' as const, label: r.dateChip(formatDayShort(filters.date)) }] : []),
    ...(summary.budget ? [{ value: 'budget' as const, label: r.budgetChip(summary.budget) }] : []),
    ...(filters.categoryIds.length
      ? [{ value: 'categories' as const, label: summary.categories ?? r.categoryChip(filters.categoryIds.length) }]
      : []),
  ];
  const drop = (kept: ChipKey[]) =>
    setFilters((f) => ({
      regionId: kept.includes('region') ? f.regionId : null,
      date: kept.includes('date') ? f.date : null,
      budgetMin: kept.includes('budget') ? f.budgetMin : null,
      budgetMax: kept.includes('budget') ? f.budgetMax : null,
      categoryIds: kept.includes('categories') ? f.categoryIds : [],
    }));

  return (
    <Screen back eyebrow={r.eyebrow} title={r.title}>
      <View style={styles.row}>
        <View style={styles.grow}>
          <SearchField
            label={r.queryLabel}
            value={input}
            onChangeText={setInput}
            maxLength={60}
            returnKeyType="search"
            onSubmitEditing={() => setQuery(input)}
          />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={discoveryStrings.discover.filterA11y}
          onPress={() => setSheet(true)}
          style={styles.filterBtn}
        >
          <FilterIcon color={activeFilterCount(filters) > 0 ? color.accent : color.neutral[900]} />
        </Pressable>
      </View>
      {chips.length > 0 ? (
        <FilterChips<ChipKey>
          mode="multiple"
          accessibilityLabel={r.filtersA11y}
          options={chips}
          value={chips.map((c) => c.value)}
          onChange={drop}
        />
      ) : null}
      {activeFilterCount(filters) > 0 ? (
        <Button
          variant="ghost"
          compact
          label={discoveryStrings.discover.clearFilters}
          onPress={() => setFilters(clearFilters(filters))}
        />
      ) : null}
      <SortRow
        sort={sort}
        onChange={setSort}
        rankingVersion={view.status === 'ready' ? view.rankingVersion : null}
      />
      {needInput || q.kind === 'invalid' ? (
        <Text style={[text.secondary, styles.muted]}>{r.needRegion}</Text>
      ) : (
        <ResultsBody
          view={view}
          regionName={region?.name ?? null}
          hasFilters={activeFilterCount(filters) > 0 || q.kind === 'ok'}
          onRetry={reloadList}
          onClear={() => {
            setInput('');
            setQuery('');
            setFilters(clearFilters(filters));
          }}
          onChangeRegion={() => setSheet(true)}
          onMore={more}
        />
      )}
      <FilterSheet
        visible={sheet}
        filters={filters}
        catalog={catalog}
        catalogFailed={failed}
        onRetryCatalog={reload}
        today={todayLocal()}
        onApply={(next) => {
          setFilters(next);
          setSheet(false);
        }}
        onClose={() => setSheet(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  grow: { flex: 1 },
  filterBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  muted: { color: color.neutral[600] },
});
