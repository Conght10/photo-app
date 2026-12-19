// UI: K2b — tất cả đánh giá của một thợ (T11). Điểm chỉ hiện khi đủ ngưỡng; có phân trang theo cursor.
import { router } from 'expo-router';
import { useState } from 'react';
import { Text } from 'react-native';
import { customerRepo } from '@/data/customer-repository';
import type { PublicReview, PublicReviewsPage } from '@/data/customer-social-types';
import { visibleScore } from '@/lib/review-rules';
import type { QueryState } from '@/lib/query-state';
import { Button } from '@/ui/Button';
import { EmptyState } from '@/ui/EmptyState';
import { QueryView } from '@/ui/QueryView';
import { RatingSummary } from '@/ui/RatingSummary';
import { ReviewFootnote } from '@/ui/ReviewCard';
import { Screen } from '@/ui/Screen';
import { color, text } from '@/ui/tokens';
import { useReportSheet } from './ReportSheet';
import { ReviewList } from './ReviewList';
import { socialStrings } from './social-strings';
import { customerScreenStrings } from './strings';
import { useCustomerQuery } from './use-customer-query';

const s = socialStrings.reviews;
const p = customerScreenStrings.profile;

export function ReviewsScreen({ slug }: { slug: string }) {
  const query = useCustomerQuery(() => customerRepo().getReviews({ slug }), [slug]);
  const [more, setMore] = useState<{ items: PublicReview[]; cursor: string | null } | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const report = useReportSheet(`/reviews/${slug}`);
  const back = () => (router.canGoBack() ? router.back() : router.replace(`/p/${slug}`));

  if (query.status === 'error' && query.error === 'NOT_FOUND') {
    return (
      <Screen back={back}>
        <EmptyState
          text={p.gone}
          action={<Button label={p.goDiscover} onPress={() => router.replace('/discover')} />}
        />
      </Screen>
    );
  }
  const state: QueryState<PublicReviewsPage> =
    query.status === 'success' ? { status: 'success', data: query.data } : { status: query.status };

  const loadMore = async (cursor: string) => {
    setLoadingMore(true);
    const r = await customerRepo().getReviews({ slug, cursor });
    setLoadingMore(false);
    if (r.ok)
      setMore((prev) => ({
        items: [...(prev?.items ?? []), ...r.value.items],
        cursor: r.value.nextCursor,
      }));
  };

  return (
    <Screen back={back} eyebrow={s.eyebrow} title={s.title}>
      <QueryView
        state={state}
        onRetry={query.reload}
        isEmpty={(p) => p.items.length === 0}
        empty={<EmptyState text={s.allNone} />}
      >
        {(page) => {
          const cursor = more ? more.cursor : page.nextCursor;
          return (
            <>
              <RatingSummary score={visibleScore(page.rating)} count={page.rating.count} />
              {page.rating.count > 0 && visibleScore(page.rating) === null ? (
                <Text style={[text.caption, { color: color.neutral[600] }]}>{s.moreHint}</Text>
              ) : null}
              <ReviewList
                items={[...page.items, ...(more?.items ?? [])]}
                onReport={(r) => r.id && report.ask({ type: 'review', reviewId: r.id })}
              />
              {cursor ? (
                <Button
                  variant="secondary"
                  label={s.loadMore}
                  loading={loadingMore}
                  onPress={() => void loadMore(cursor)}
                />
              ) : null}
              <ReviewFootnote />
            </>
          );
        }}
      </QueryView>
      {report.element}
    </Screen>
  );
}

