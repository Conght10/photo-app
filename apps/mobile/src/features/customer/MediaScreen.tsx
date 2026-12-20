// UI: K2a — ảnh mẫu của thợ (lưới + chip thể loại + khung xem ảnh). "Báo cáo ảnh" mở K11 với đích là ảnh.
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { customerRepo } from '@/data/customer-repository';
import type { MediaPage, PublicMediaItem } from '@/data/customer-discovery-types';
import { Button } from '@/ui/Button';
import { EmptyState } from '@/ui/EmptyState';
import { FilterChips } from '@/ui/FilterChips';
import { FlagIcon } from '@/ui/icons';
import { PortfolioGrid } from '@/ui/PortfolioGrid';
import { ErrorState, Skeleton } from '@/ui/QueryView';
import { Screen } from '@/ui/Screen';
import { color, radius, spacing, text } from '@/ui/tokens';
import { useReportSheet } from './ReportSheet';
import { discoveryStrings } from './discovery-strings';

const m = discoveryStrings.media;
const ALL = 'all';
const PAGE = 24;

type State =
  | { status: 'loading' }
  | { status: 'error'; gone: boolean }
  | {
      status: 'ready';
      items: PublicMediaItem[];
      categories: MediaPage['categories'];
      cursor: string | null;
      loadingMore: boolean;
    };

export function MediaScreen({ slug }: { slug: string }) {
  const [category, setCategory] = useState<string>(ALL);
  const [state, setState] = useState<State>({ status: 'loading' });
  const [tick, setTick] = useState(0);
  const run = useRef(0);
  const report = useReportSheet(`/media/${slug}`);
  const categoryId = category === ALL ? null : Number(category);

  useEffect(() => {
    run.current += 1;
    const mine = run.current;
    setState({ status: 'loading' });
    void customerRepo()
      .getMedia({ slug, categoryId, limit: PAGE })
      .then((r) => {
        if (run.current !== mine) return;
        if (!r.ok) return setState({ status: 'error', gone: r.error === 'NOT_FOUND' });
        setState({
          status: 'ready',
          items: r.value.items,
          categories: r.value.categories,
          cursor: r.value.nextCursor,
          loadingMore: false,
        });
      });
  }, [slug, categoryId, tick]);

  const more = useCallback(() => {
    if (state.status !== 'ready' || !state.cursor || state.loadingMore) return;
    const mine = run.current;
    const cursor = state.cursor;
    setState({ ...state, loadingMore: true });
    void customerRepo()
      .getMedia({ slug, categoryId, cursor, limit: PAGE })
      .then((r) => {
        if (run.current !== mine) return;
        setState((s) =>
          s.status !== 'ready'
            ? s
            : r.ok
              ? { ...s, items: [...s.items, ...r.value.items], cursor: r.value.nextCursor, loadingMore: false }
              : { ...s, loadingMore: false },
        );
      });
  }, [state, slug, categoryId]);

  const leave = () => (router.canGoBack() ? router.back() : router.replace(`/p/${slug}`));

  return (
    <Screen back eyebrow={m.eyebrow} title={m.title}>
      {state.status === 'loading' ? <Skeleton /> : null}
      {state.status === 'error' ? (
        state.gone ? (
          <EmptyState text={m.gone} action={<Button label={m.back} onPress={leave} />} />
        ) : (
          <ErrorState onRetry={() => setTick((n) => n + 1)} />
        )
      ) : null}
      {state.status === 'ready' ? (
        <>
          {state.categories.length > 1 ? (
            <FilterChips<string>
              accessibilityLabel={m.filterA11y}
              options={[
                { value: ALL, label: m.allCategories },
                ...state.categories.map((c) => ({ value: String(c.id), label: c.name })),
              ]}
              value={[category]}
              onChange={(v) => setCategory(v[0] ?? ALL)}
            />
          ) : null}
          {state.items.length === 0 ? (
            <EmptyState text={m.empty} action={<Button label={m.back} onPress={leave} />} />
          ) : (
            <PortfolioGrid
              maxVisible={state.items.length}
              photos={state.items.map((p, i) => ({
                id: p.id,
                source: { uri: p.url ?? p.thumbUrl ?? '' },
                accessibilityLabel: m.photoA11y(i + 1, state.items.length),
              }))}
              viewerAction={(photo, close) => (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={m.reportA11y}
                  onPress={() => {
                    close();
                    report.ask({ type: 'media', mediaId: photo.id });
                  }}
                  style={styles.report}
                >
                  <FlagIcon color={color.white} />
                  <Text style={[text.chip, styles.reportText]}>{m.report}</Text>
                </Pressable>
              )}
            />
          )}
          {state.cursor ? (
            <Button
              variant="secondary"
              label={m.more}
              loading={state.loadingMore}
              onPress={more}
            />
          ) : null}
        </>
      ) : null}
      {report.element}
    </Screen>
  );
}

const styles = StyleSheet.create({
  report: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[1],
    paddingHorizontal: spacing[3],
    borderRadius: radius.pill,
    backgroundColor: color.ink,
  },
  reportText: { color: color.white },
});
