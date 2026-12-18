import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatVnd } from '@shotbook/shared';
import { customerStrings } from './customer-strings';
import { HeartIcon } from './icons';
import { PhotoImage, type PhotoSource } from './PhotoImage';
import { RatingSummary } from './RatingSummary';
import { color, fonts, minTouch, radius, spacing, surface, text } from './tokens';
import { useReduceTransparency } from './useReduceTransparency';
import { VerifiedBadge } from './VerifiedBadge';

const PHOTO_RATIO = 16 / 10;

type Props = {
  name: string;
  photo: PhotoSource;
  /** "Chân dung" — thể loại chính. */
  categoryLabel: string;
  /** "Hà Nội". */
  areaLabel: string;
  verified?: boolean;
  rating?: { score: number | null; count: number };
  /** Giá gói rẻ nhất đang nhận, đồng (số nguyên). `null` = chưa có gói → không hiện giá. */
  fromPriceVnd: number | null;
  /** Chip lịch trống ("Trống T7, CN"); chỉ truyền khi có giờ trống thật trong 7 ngày. */
  availabilityLabel?: string | undefined;
  saved?: boolean;
  onToggleSave?: () => void;
  onPress?: () => void;
};

/** Thẻ thợ trong danh sách Khám phá/Đã lưu (docs/20 §2.27). Nút tim nằm trên ảnh, tách khỏi vùng bấm của thẻ. */
export function PhotographerCard({
  name,
  photo,
  categoryLabel,
  areaLabel,
  verified = false,
  rating,
  fromPriceVnd,
  availabilityLabel,
  saved = false,
  onToggleSave,
  onPress,
}: Props) {
  const s = customerStrings.photographerCard;
  const solid = useReduceTransparency();
  return (
    <View style={[solid ? surface.cardSolid : surface.card, styles.card]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={name}
        onPress={onPress}
        style={({ pressed }) => [styles.press, pressed && styles.pressed]}
      >
        <PhotoImage source={photo} style={styles.photo} />
        <View style={styles.body}>
          <View style={styles.nameRow}>
            <Text style={[text.rowPrimary, styles.name]} numberOfLines={2}>
              {name}
            </Text>
            {verified ? <VerifiedBadge size="sm" /> : null}
          </View>
          <Text style={text.secondary}>{`${categoryLabel} · ${areaLabel}`}</Text>
          <View style={styles.metaRow}>
            {rating ? (
              <RatingSummary score={rating.score} count={rating.count} variant="compact" />
            ) : (
              <View />
            )}
            {fromPriceVnd !== null ? (
              <Text style={[text.rowPrimary, text.numeric]}>
                {s.priceFrom(formatVnd(fromPriceVnd))}
              </Text>
            ) : null}
          </View>
          {availabilityLabel ? (
            <View style={styles.chip}>
              <Text style={styles.chipText}>{availabilityLabel}</Text>
            </View>
          ) : null}
        </View>
      </Pressable>
      {onToggleSave ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={saved ? s.unsave : s.save}
          accessibilityState={{ selected: saved }}
          onPress={onToggleSave}
          style={({ pressed }) => [
            styles.heart,
            { backgroundColor: solid ? color.white : color.glass.tintStrong },
            pressed && styles.pressedBtn,
          ]}
        >
          <HeartIcon size={22} color={saved ? color.ink : color.neutral[900]} filled={saved} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** Khung chờ tải cùng kích thước thẻ thật. */
export function PhotographerCardSkeleton() {
  return (
    <View accessible accessibilityState={{ busy: true }} style={[surface.cardSolid, styles.card]}>
      <View style={styles.photo} />
      <View style={styles.skeletonBody}>
        <View style={[styles.line, styles.lineWide]} />
        <View style={[styles.line, styles.lineMid]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { overflow: 'hidden', padding: 0 },
  press: { borderRadius: radius.card },
  pressed: { backgroundColor: color.secondary },
  photo: { width: '100%', aspectRatio: PHOTO_RATIO, backgroundColor: color.photoPlaceholder },
  body: { gap: spacing[1], padding: spacing[4] },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  name: { flexShrink: 1 },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[3],
    paddingTop: spacing[2],
  },
  chip: {
    alignSelf: 'flex-start',
    marginTop: spacing[2],
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[1],
    borderRadius: radius.pill,
    backgroundColor: color.status.success.bg,
  },
  chipText: { ...text.caption, ...fonts.bold, color: color.status.success.fg },
  heart: {
    position: 'absolute',
    top: spacing[3],
    right: spacing[3],
    width: minTouch,
    height: minTouch,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressedBtn: { opacity: 0.7 },
  skeletonBody: { gap: spacing[2], padding: spacing[4] },
  line: { height: 16, borderRadius: radius.pill, backgroundColor: color.secondary },
  lineWide: { width: '60%' },
  lineMid: { width: '40%' },
});
