import { View } from 'react-native';
import type { PublicReview } from '@/data/customer-social-types';
import { Button } from '@/ui/Button';
import { ReviewCard } from '@/ui/ReviewCard';
import { spacing } from '@/ui/tokens';
import { socialStrings } from './social-strings';

/** Danh sách thẻ đánh giá (K2, K2b) + "Báo cáo đánh giá" dưới từng thẻ (K11). Chỉ hiện đánh giá thật từ server. */
export function ReviewList({
  items,
  onReport,
}: {
  items: PublicReview[];
  onReport: (review: PublicReview) => void;
}) {
  const s = socialStrings.reviews;
  return (
    <View style={{ gap: spacing[3] }}>
      {items.map((r, i) => (
        <View key={r.id ?? `${r.authorDisplay}-${i}`} style={{ gap: spacing[1] }}>
          <ReviewCard
            authorName={r.authorDisplay}
            shootMonth={r.shootMonth}
            rating={r.rating}
            body={r.body}
            reply={r.reply ?? undefined}
          />
          {r.id ? (
            <Button
              variant="ghost"
              compact
              label={s.report}
              accessibilityLabel={s.reportA11y(r.authorDisplay)}
              onPress={() => onReport(r)}
            />
          ) : null}
        </View>
      ))}
    </View>
  );
}
