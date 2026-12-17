import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { OwnerBooking } from '@/lib/booking-model';
import { formatTime } from '@/lib/datetime';
import { color, minTouch, radius, spacing, text } from '@/ui/tokens';
import { StatusChip } from './StatusChip';

/**
 * Hàng lịch (docs/19 §4): với lịch, GIỜ là thông tin chính → cột giờ bên trái, chữ số tabular.
 * Không tự có nền: đặt nhiều hàng trong MỘT `Card` (hàng cuối `last` để bỏ đường kẻ). Dùng cho M3 "Sau đó", M4.
 */
export function ScheduleRow({
  booking,
  onPress,
  caption,
  last = false,
  timeLabel,
}: {
  booking: OwnerBooking;
  onPress: () => void;
  caption?: string;
  /** Hàng cuối trong thẻ: không vẽ đường kẻ dưới. */
  last?: boolean;
  /** Thay cột giờ (vd. "T4" khi nhóm theo ngày). */
  timeLabel?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.row, !last && styles.line, pressed && styles.pressed]}
    >
      <Text style={styles.start}>{timeLabel ?? formatTime(booking.startsAt)}</Text>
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
    minHeight: minTouch + spacing[5],
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    paddingVertical: spacing[3],
    borderRadius: radius.inner,
  },
  line: { borderBottomWidth: 1, borderBottomColor: color.divider, borderRadius: 0 },
  pressed: { opacity: 0.6 },
  start: { ...text.rowPrimary, ...text.numeric, width: 52 },
  body: { flex: 1, gap: spacing[1] },
  name: text.rowPrimary,
  meta: text.caption,
});
