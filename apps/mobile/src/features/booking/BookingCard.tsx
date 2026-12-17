import { formatVnd } from '@shotbook/shared';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatDayShort, formatTimeRange, toLocalDate } from '@/lib/datetime';
import type { OwnerBooking } from '@/lib/booking-model';
import { spacing, surface, text } from '@/ui/tokens';
import { useReduceTransparency } from '@/ui/useReduceTransparency';
import { StatusChip } from './StatusChip';

type Props = {
  booking: OwnerBooking;
  onPress: () => void;
  /** Dòng phụ (vd. "Hết hạn giữ chỗ lúc 10:00") thay cho dòng gói chụp. */
  caption?: string;
  /** Ghi kèm ngày trước giờ (dùng khi danh sách trộn nhiều ngày). */
  showDay?: boolean;
};

/** Thẻ lịch trắng trong mờ (ADR-019), không blur. Tên khách đã là tiêu đề nên không lặp avatar. */
export function BookingCard({ booking, onPress, caption, showDay = false }: Props) {
  const solid = useReduceTransparency();
  const range = formatTimeRange(booking.startsAt, booking.endsAt);
  const time = showDay ? `${formatDayShort(toLocalDate(booking.startsAt))} · ${range}` : range;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint={booking.packageName}
      onPress={onPress}
      style={({ pressed }) => [solid ? surface.cardSolid : surface.card, styles.card, pressed && styles.pressed]}
    >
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
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing[1], padding: spacing[4] },
  pressed: { opacity: 0.7 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[2],
  },
  name: { ...text.rowPrimary, flexShrink: 1 },
  time: { ...text.secondary, ...text.numeric, fontWeight: text.secondary.fontWeight },
  meta: { ...text.secondary, flex: 1 },
  money: { ...text.secondary, ...text.numeric, fontWeight: text.secondary.fontWeight },
});
