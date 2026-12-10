import { formatVnd } from '@shotbook/shared';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatDayShort, formatTimeRange, toLocalDate } from '@/lib/datetime';
import type { OwnerBooking } from '@/lib/booking-model';
import { Avatar } from '@/ui/Avatar';
import { color, fontSize, fonts, radius, spacing } from '@/ui/tokens';
import { StatusChip } from './StatusChip';

type Props = {
  booking: OwnerBooking;
  onPress: () => void;
  /** Dòng phụ (vd. "Hết hạn giữ chỗ lúc 10:00") thay cho dòng gói chụp. */
  caption?: string;
  /** Ghi kèm ngày trước giờ (dùng khi danh sách trộn nhiều ngày). */
  showDay?: boolean;
};

/** Thẻ lịch nền trắng đặc (nội dung không dùng kính — ADR-016). */
export function BookingCard({ booking, onPress, caption, showDay = false }: Props) {
  const range = formatTimeRange(booking.startsAt, booking.endsAt);
  const time = showDay ? `${formatDayShort(toLocalDate(booking.startsAt))} · ${range}` : range;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint={booking.packageName}
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <Avatar name={booking.clientName} />
      <View style={styles.body}>
        <View style={styles.row}>
          <Text style={styles.name} numberOfLines={1}>
            {booking.clientName}
          </Text>
          <StatusChip status={booking.status} claimed={booking.claimedPaidAt !== null} />
        </View>
        <Text style={styles.time}>{time}</Text>
        <View style={styles.row}>
          <Text style={styles.meta} numberOfLines={2}>
            {caption ?? booking.packageName}
          </Text>
          <Text style={styles.money}>{formatVnd(booking.totalVnd)}</Text>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    gap: spacing[3],
    padding: spacing[3],
    backgroundColor: color.surface,
    borderRadius: radius.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: color.neutral[200],
  },
  pressed: { backgroundColor: color.neutral[50] },
  body: { flex: 1, gap: 2 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[2],
  },
  name: { ...fonts.semibold, flexShrink: 1, fontSize: fontSize.base, color: color.neutral[900] },
  time: { ...fonts.medium, fontSize: fontSize.sm, color: color.neutral[800] },
  meta: { ...fonts.regular, flex: 1, fontSize: fontSize.sm, color: color.neutral[600] },
  money: { ...fonts.medium, fontSize: fontSize.sm, color: color.neutral[800] },
});
