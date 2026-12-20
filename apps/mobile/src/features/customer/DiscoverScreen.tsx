// UI: K1 — Khám phá (T8). Khu vực bắt buộc (không dùng GPS); thẻ thợ, lọc, sắp xếp, "còn lịch cuối tuần này".
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { customerRepo } from '@/data/customer-repository';
import type { SearchSort } from '@/data/customer-discovery-types';
import { formatDayShort } from '@/lib/datetime';
import { Button } from '@/ui/Button';
import { CategoryTile } from '@/ui/CategoryTile';
import { EmptyState } from '@/ui/EmptyState';
import { FilterTileGroup } from '@/ui/FilterTile';
import { FilterIcon } from '@/ui/icons';
import { Screen } from '@/ui/Screen';
import { SearchField } from '@/ui/SearchField';
import { Sheet } from '@/ui/Sheet';
import { color, spacing, text } from '@/ui/tokens';
import { DiscoveryCardItem } from './DiscoveryCards';
import { FilterSheet } from './FilterSheet';
import { ResultsBody } from './ResultsBody';
import { SortRow } from './SortRow';
import {
  activeFilterCount,
  buildRequest,
  checkQuery,
  clearFilters,
  emptyFilters,
  filtersToParams,
  toggleCategory,
  type DiscoverFilters,
} from './discover-filters';
import { discoveryStrings } from './discovery-strings';
import { filterSummary } from './filter-summary';
import { customerScreenStrings } from './strings';
import { rememberRegion, rememberedRegion, todayLocal, useCatalog } from './use-catalog';
import { useCustomerQuery } from './use-customer-query';
import { useSearchPages } from './use-search-pages';

const s = discoveryStrings.discover;
const head = customerScreenStrings.discover;

export function DiscoverScreen() {
  const { catalog, failed, reload } = useCatalog();
  const [filters, setFilters] = useState<DiscoverFilters>(() => emptyFilters(rememberedRegion()));
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<SearchSort>('soonest');
  const [sheet, setSheet] = useState(false);
  const [why, setWhy] = useState(false);
  const today = todayLocal();

  const region = catalog?.regions.find((r) => r.id === filters.regionId) ?? null;
  const request = filters.regionId === null ? null : buildRequest(filters, { sort });
  const { view, reload: reloadList } = useSearchPages(request);
  const home = useCustomerQuery(
    () => customerRepo().getDiscoverHome(filters.regionId),
    [filters.regionId],
    { enabled: filters.regionId !== null },
  );
  const weekend = home.status === 'success' ? home.data.freeThisWeekend : [];

  const apply = (next: DiscoverFilters) => {
    rememberRegion(next.regionId);
    setFilters(next);
    setSheet(false);
  };
  const openResults = (q: string) =>
    router.push({ pathname: '/search', params: filtersToParams(filters, q, sort) });
  const summary = filterSummary(filters, catalog);

  return (
    <Screen inTabs eyebrow={head.eyebrow} title={head.title}>
      <View style={styles.searchRow}>
        <View style={styles.grow}>
          <SearchField
            label={s.searchLabel}
            value={query}
            onChangeText={setQuery}
            returnKeyType="search"
            maxLength={60}
            onSubmitEditing={() => {
              if (checkQuery(query).kind === 'ok') openResults(query.trim());
            }}
          />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={s.filterA11y}
          onPress={() => setSheet(true)}
          style={styles.filterBtn}
        >
          <FilterIcon color={activeFilterCount(filters) > 0 ? color.accent : color.neutral[900]} />
        </Pressable>
      </View>
      <FilterTileGroup
        items={[
          {
            key: 'region',
            label: s.tileRegion,
            value: region?.name ?? s.tileUnset,
            active: region !== null,
            onPress: () => setSheet(true),
          },
          {
            key: 'date',
            label: s.tileDate,
            value: filters.date ? formatDayShort(filters.date) : s.tileAnyDate,
            active: filters.date !== null,
            onPress: () => setSheet(true),
          },
          {
            key: 'budget',
            label: s.tileBudget,
            value: summary.budget ?? s.tileAnyBudget,
            active: summary.budget !== null,
            onPress: () => setSheet(true),
          },
        ]}
      />
      {catalog && catalog.categories.length > 0 ? (
        <View style={styles.block}>
          <Text style={text.cardTitle}>{s.categoriesTitle}</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.tiles}
          >
            {catalog.categories.map((c) => (
              <CategoryTile
                key={c.id}
                label={c.name}
                photo={c.photoUrl ? { uri: c.photoUrl } : null}
                selected={filters.categoryIds.includes(c.id)}
                onPress={() =>
                  setFilters((f) => ({ ...f, categoryIds: toggleCategory(f.categoryIds, c.id) }))
                }
              />
            ))}
          </ScrollView>
        </View>
      ) : null}

      {filters.regionId === null ? (
        <EmptyState
          text={failed ? s.error : s.pickRegion}
          action={
            <Button
              variant="secondary"
              label={failed ? s.retry : s.changeRegion}
              onPress={failed ? reload : () => setSheet(true)}
            />
          }
        />
      ) : (
        <>
          {weekend.length > 0 ? (
            <View style={styles.block}>
              <Text accessibilityRole="header" style={text.cardTitle}>
                {s.weekendTitle}
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.tiles}
              >
                {weekend.map((c) => (
                  <View key={c.slug} style={styles.weekendCard}>
                    <DiscoveryCardItem card={c} />
                  </View>
                ))}
              </ScrollView>
            </View>
          ) : null}
          <View style={styles.block}>
            <Text accessibilityRole="header" style={text.cardTitle}>
              {s.listTitle}
            </Text>
            <SortRow
              sort={sort}
              onChange={setSort}
              rankingVersion={view.status === 'ready' ? view.rankingVersion : null}
            />
            <ResultsBody
              view={view}
              regionName={region?.name ?? null}
              hasFilters={activeFilterCount(filters) > 0}
              onRetry={reloadList}
              onClear={() => setFilters(clearFilters(filters))}
              onChangeRegion={() => setSheet(true)}
            />
            {view.status === 'ready' && view.hasMore ? (
              <Button variant="secondary" label={s.seeAll} onPress={() => openResults('')} />
            ) : null}
            <Button variant="ghost" compact label={s.why} onPress={() => setWhy(true)} />
          </View>
        </>
      )}

      <FilterSheet
        visible={sheet}
        filters={filters}
        catalog={catalog}
        catalogFailed={failed}
        onRetryCatalog={reload}
        today={today}
        onApply={apply}
        onClose={() => setSheet(false)}
      />
      <Sheet visible={why} title={s.why} onClose={() => setWhy(false)}>
        <View style={styles.block}>
          <Text style={text.body}>{s.whyBody}</Text>
          <Button label={s.whyClose} onPress={() => setWhy(false)} />
        </View>
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  grow: { flex: 1 },
  filterBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  block: { gap: spacing[3] },
  tiles: { gap: spacing[3] },
  weekendCard: { width: 280 },
});
