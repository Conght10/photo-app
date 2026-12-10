import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { OwnerBooking } from '@/lib/booking-model';
import { formatTime } from '@/lib/datetime';
import { color, fontSize, fonts, radius, spacing } from '@/ui/tokens';
import { StatusChip } from './StatusChip';

/**
 * Hàng lịch (docs/19 §4): với lịch, GIỜ là thông tin chính → cột giờ bên trái, chữ số tabular.
 * Dùng cho danh sách theo ngày (M3 "Sắp tới", M4). Việc cần làm dùng NeedsActionCard.
 */
export function ScheduleRow({
  booking,
  onPress,
  caption,
}: {
  booking: OwnerBooking;
  onPress: () => void;
  caption?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View style={styles.timeCol}>
        <Text style={styles.start}>{formatTime(booking.startsAt)}</Text>
        <Text style={styles.end}>{formatTime(booking.endsAt)}</Text>
      </View>
      <View style={styles.divider} />
      <View style={styles.body}>
        <Text style={styles.name} numberOfLines={1}>
          {booking.clientName}
        </Text>
        <Text style={styles.meta} numberOfLines={1}>
          {caption ?? booking.packageName}
        </Text>
      </View>
      <StatusChip status={booking.status} claimed={booking.claimedPaidAt !== null} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    paddingVertical: spacing[3],
    paddingHorizontal: spacing[4],
    backgroundColor: color.surface,
    borderRadius: radius.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: color.neutral[200],
  },
  pressed: { backgroundColor: color.neutral[50] },
  timeCol: { width: 52 },
  start: {
    ...fonts.semibold,
    fontSize: fontSize.base,
    color: color.neutral[900],
    fontVariant: ['tabular-nums'],
  },
  end: {
    ...fonts.regular,
    fontSize: fontSize.xs,
    color: color.neutral[600],
    fontVariant: ['tabular-nums'],
  },
  divider: { width: 2, alignSelf: 'stretch', borderRadius: 1, backgroundColor: color.neutral[100] },
  body: { flex: 1, gap: 2 },
  name: { ...fonts.semibold, fontSize: fontSize.base, color: color.neutral[900] },
  meta: { ...fonts.regular, fontSize: fontSize.sm, color: color.neutral[600] },
});
