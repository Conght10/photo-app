import { formatVnd } from '@shotbook/shared';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatDayShort, formatTimeRange, toLocalDate } from '@/lib/datetime';
import type { OwnerBooking } from '@/lib/booking-model';
import { color, fontSize, radius, spacing } from '@/ui/tokens';
import { StatusChip } from './StatusChip';

type Props = {
  booking: OwnerBooking;
  onPress: () => void;
  /** Dòng phụ (vd. "Hết hạn giữ chỗ lúc 10:00") thay cho dòng gói chụp. */
  caption?: string;
  /** Ghi kèm ngày trước giờ (dùng khi danh sách trộn nhiều ngày). */
  showDay?: boolean;
};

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
      <View style={styles.row}>
        <Text style={styles.time}>{time}</Text>
        <StatusChip status={booking.status} claimed={booking.claimedPaidAt !== null} />
      </View>
      <Text style={styles.name}>{booking.clientName}</Text>
      <View style={styles.row}>
        <Text style={styles.meta} numberOfLines={1}>
          {caption ?? booking.packageName}
        </Text>
        <Text style={styles.money}>{formatVnd(booking.totalVnd)}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing[1],
    padding: spacing[3],
    backgroundColor: color.white,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: color.neutral[100],
  },
  pressed: { backgroundColor: color.neutral[50] },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[2],
    flexWrap: 'wrap',
  },
  time: { fontSize: fontSize.sm, fontWeight: '700', color: color.neutral[800] },
  name: { fontSize: fontSize.base, fontWeight: '600', color: color.neutral[900] },
  meta: { flex: 1, fontSize: fontSize.sm, color: color.neutral[600] },
  money: { fontSize: fontSize.sm, color: color.neutral[800] },
});
