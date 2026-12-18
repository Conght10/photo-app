import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { toLocalDate } from '@/lib/datetime';
import { Avatar } from './Avatar';
import { customerStrings } from './customer-strings';
import { StarIcon } from './icons';
import { color, minTouch, radius, spacing, surface, text } from './tokens';
import { useReduceTransparency } from './useReduceTransparency';

const BODY_LINES = 6;

type Props = {
  /** Tên rút gọn ("Lan P."). */
  authorName: string;
  /** Thời điểm buổi chụp (ISO); chỉ hiện tháng/năm theo Asia/Ho_Chi_Minh. */
  shotAt: string;
  /** Số sao nguyên 1–5. */
  rating: number;
  body: string;
  /** Trả lời của thợ (nếu có). */
  reply?: string | undefined;
};

/** Thẻ đánh giá (docs/20 §2.33): avatar + tên + tháng chụp · sao · nội dung ≤ 6 dòng + "Xem thêm" · trả lời của thợ. */
export function ReviewCard({ authorName, shotAt, rating, body, reply }: Props) {
  const s = customerStrings.review;
  const solid = useReduceTransparency();
  const [expanded, setExpanded] = useState(false);
  const [truncated, setTruncated] = useState(false);
  const [year, month] = toLocalDate(shotAt).split('-');
  return (
    <View style={[solid ? surface.cardSolid : surface.card, styles.card]}>
      <View style={styles.header}>
        <Avatar name={authorName} size={32} />
        <View style={styles.headerText}>
          <Text style={text.rowPrimary}>{authorName}</Text>
          <Text style={text.caption}>{s.shotMonth(Number(month), Number(year))}</Text>
        </View>
      </View>
      <View
        accessible
        accessibilityLabel={customerStrings.rating.input.result(rating)}
        style={styles.stars}
      >
        {[1, 2, 3, 4, 5].map((n) => (
          <StarIcon key={n} size={14} color={color.neutral[900]} filled={n <= rating} />
        ))}
      </View>
      <Text
        style={text.body}
        numberOfLines={expanded ? undefined : BODY_LINES}
        onTextLayout={(e) => {
          if (!expanded) setTruncated(e.nativeEvent.lines.length > BODY_LINES);
        }}
      >
        {body}
      </Text>
      {truncated || expanded ? (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          onPress={() => setExpanded((v) => !v)}
          style={styles.more}
        >
          <Text style={[text.chip, styles.moreText]}>{expanded ? s.less : s.more}</Text>
        </Pressable>
      ) : null}
      {reply ? (
        <View style={styles.reply}>
          <Text style={text.sectionLabel}>{s.photographerReply}</Text>
          <Text style={text.body}>{reply}</Text>
        </View>
      ) : null}
    </View>
  );
}

/** Dòng chú thích cuối nhóm đánh giá. */
export function ReviewFootnote() {
  return <Text style={text.caption}>{customerStrings.review.footnote}</Text>;
}

const styles = StyleSheet.create({
  card: { gap: spacing[3], padding: spacing[4] },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing[3] },
  headerText: { flex: 1 },
  stars: { flexDirection: 'row', gap: spacing[1] },
  more: { alignSelf: 'flex-start', minHeight: minTouch, justifyContent: 'center' },
  moreText: { color: color.accent },
  reply: {
    gap: spacing[1],
    padding: spacing[3],
    borderRadius: radius.inner,
    backgroundColor: color.secondary,
  },
});
