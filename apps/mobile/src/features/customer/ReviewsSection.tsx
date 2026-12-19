import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { customerRepo } from '@/data/customer-repository';
import type { PublicReviewsPage } from '@/data/customer-social-types';
import { visibleScore } from '@/lib/review-rules';
import type { QueryState } from '@/lib/query-state';
import { Button } from '@/ui/Button';
import { ErrorState, Skeleton } from '@/ui/QueryView';
import { RatingSummary } from '@/ui/RatingSummary';
import { color, spacing, text } from '@/ui/tokens';
import { ReviewList } from './ReviewList';
import { useReportSheet } from './ReportSheet';
import { socialStrings } from './social-strings';
import { customerScreenStrings } from './strings';
import { useCustomerQuery } from './use-customer-query';

const s = socialStrings.reviews;
const PREVIEW = 3;

/** Khối "Đánh giá" ở K2 (docs/25 K2 #4): điểm chỉ khi ≥ 3 đánh giá, tối đa 3 thẻ, "Xem tất cả" → K2b. */
export function ReviewsSection({ slug, name }: { slug: string; name: string }) {
  const query = useCustomerQuery(() => customerRepo().getReviews({ slug, limit: PREVIEW }), [slug]);
  const report = useReportSheet(`/p/${slug}`, name);
  const state: QueryState<PublicReviewsPage> =
    query.status === 'success' ? { status: 'success', data: query.data } : { status: query.status };
  return (
    <View style={styles.section}>
      <Text style={text.cardTitle}>{customerScreenStrings.profile.reviewsTitle}</Text>
      {state.status === 'loading' ? <Skeleton rows={1} /> : null}
      {state.status === 'error' ? <ErrorState onRetry={query.reload} /> : null}
      {state.status === 'success' ? (
        state.data.items.length === 0 ? (
          <Text style={[text.secondary, styles.muted]}>{s.none}</Text>
        ) : (
          <>
            <RatingSummary score={visibleScore(state.data.rating)} count={state.data.rating.count} />
            <ReviewList
              items={state.data.items}
              onReport={(r) => r.id && report.ask({ type: 'review', reviewId: r.id })}
            />
            {state.data.rating.count > state.data.items.length ? (
              <Button
                variant="secondary"
                label={s.seeAll}
                onPress={() => router.push(`/reviews/${slug}`)}
              />
            ) : null}
          </>
        )
      ) : null}
      {report.element}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing[3] },
  muted: { color: color.neutral[600] },
});
