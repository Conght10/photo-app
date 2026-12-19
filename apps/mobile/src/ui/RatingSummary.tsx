import { StyleSheet, Text, View } from 'react-native';
import { MIN_REVIEWS_FOR_SCORE } from '@/lib/review-rules';
import { customerStrings } from './customer-strings';
import { StarIcon } from './icons';
import { color, spacing, text } from './tokens';

/** Dưới ngưỡng này chỉ hiện số đánh giá, không điểm trung bình (docs/20 §3.9, docs/27). Nguồn ở lib/review-rules. */
export { MIN_REVIEWS_FOR_SCORE };

/** 4.87 → "4,9" (một chữ số thập phân, dấu phẩy). Điểm đánh giá, không phải tiền. */
export function formatRatingScore(score: number): string {
  return score.toFixed(1).replace('.', ',');
}

type Props = {
  /** Điểm trung bình 1–5; bỏ trống / count = 0 → "Chưa có đánh giá". */
  score?: number | null | undefined;
  count: number;
  /** `compact` = "4,9 (32)" trên thẻ thợ (sao 14); `full` = "4,9 · 32 đánh giá" ở trang thợ (sao 16). */
  variant?: 'full' | 'compact';
};

/** Điểm luôn kèm số đánh giá (docs/20 §2.33, §3.9). Không sao rỗng, không "Mới". */
export function RatingSummary({ score, count, variant = 'full' }: Props) {
  const s = customerStrings.rating;
  if (count <= 0) return <Text style={text.secondary}>{s.none}</Text>;
  if (score == null || count < MIN_REVIEWS_FOR_SCORE) {
    return <Text style={text.secondary}>{s.count(count)}</Text>;
  }
  const scoreText = formatRatingScore(score);
  const compact = variant === 'compact';
  return (
    <View accessible accessibilityLabel={s.a11y(scoreText, count)} style={styles.row}>
      <StarIcon size={compact ? 14 : 16} color={color.neutral[900]} filled />
      <Text style={[compact ? text.secondary : text.rowPrimary, text.numeric, styles.score]}>
        {compact ? s.compact(scoreText, count) : scoreText}
      </Text>
      {compact ? null : <Text style={text.secondary}>{`· ${s.count(count)}`}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing[1] },
  score: { color: color.neutral[900] },
});
