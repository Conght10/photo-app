import { StyleSheet, Text, View } from 'react-native';
import { Button } from '@/ui/Button';
import { EmptyState } from '@/ui/EmptyState';
import { ErrorState } from '@/ui/QueryView';
import { PhotographerCardSkeleton } from '@/ui/PhotographerCard';
import { color, spacing, text } from '@/ui/tokens';
import { DiscoveryCardList } from './DiscoveryCards';
import { discoveryStrings } from './discovery-strings';
import type { SearchView } from './use-search-pages';

const s = discoveryStrings.discover;
const r = discoveryStrings.results;

/** Bốn trạng thái của danh sách thợ (K1/K1a): đang tải (skeleton) · lỗi (giữ bộ lọc) · trống · có dữ liệu. */
export function ResultsBody({
  view,
  regionName,
  hasFilters,
  onRetry,
  onClear,
  onChangeRegion,
  onMore,
}: {
  view: SearchView;
  regionName: string | null;
  /** Có từ khoá hoặc bộ lọc ngoài khu vực. */
  hasFilters: boolean;
  onRetry: () => void;
  onClear: () => void;
  onChangeRegion: () => void;
  onMore?: () => void;
}) {
  if (view.status === 'idle') return null;
  if (view.status === 'loading')
    return (
      <View style={styles.list} accessibilityRole="progressbar">
        <PhotographerCardSkeleton />
        <PhotographerCardSkeleton />
      </View>
    );
  if (view.status === 'error') return <ErrorState onRetry={onRetry} />;
  if (view.items.length === 0)
    return hasFilters || !regionName ? (
      <EmptyState
        text={s.noMatch}
        action={<Button variant="secondary" label={s.clearFilters} onPress={onClear} />}
      />
    ) : (
      <EmptyState
        text={s.emptyRegion(regionName)}
        action={<Button variant="secondary" label={s.changeRegion} onPress={onChangeRegion} />}
      />
    );
  return (
    <View style={styles.list}>
      <View accessibilityLiveRegion="polite" accessibilityLabel={r.liveUpdated} />
      <DiscoveryCardList items={view.items} />
      {onMore && view.hasMore && !view.capped ? (
        <Button
          variant="secondary"
          label={r.more}
          loading={view.loadingMore}
          onPress={onMore}
        />
      ) : null}
      {view.moreFailed ? <Text style={[text.secondary, styles.muted]}>{s.error}</Text> : null}
      {view.capped ? <Text style={[text.secondary, styles.muted]}>{r.pageCap}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing[3] },
  muted: { color: color.neutral[600] },
});
