import { formatVnd } from '@shotbook/shared';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatDayShort, formatTime, formatTimeRange, toLocalDate } from '@/lib/datetime';
import type { NeedsActionItem } from '@/lib/needs-action';
import { Avatar } from '@/ui/Avatar';
import { color, fontSize, fonts, minTouch, radius, spacing } from '@/ui/tokens';
import { todayStrings as s } from './strings';

type Props = {
  item: NeedsActionItem;
  onOpen: () => void;
  onAction: () => void;
};

/**
 * Thẻ hành động (docs/19 §4): ai → cần làm gì → nút làm ngay. "Khách báo đã chuyển" là điểm nhấn E1:
 * nền vàng nhạt, hiện SỐ CỌC + MÃ NỘI DUNG CK để đối chiếu trong app ngân hàng (không hiện tổng tiền).
 */
export function NeedsActionCard({ item, onOpen, onAction }: Props) {
  const { booking, reason } = item;
  const urgent = reason === 'claimed';
  const when = `${formatDayShort(toLocalDate(booking.startsAt))} · ${formatTimeRange(booking.startsAt, booking.endsAt)}`;
  const detail =
    reason === 'claimed'
      ? s.reason.claimed(formatVnd(booking.depositVnd), booking.depositCode)
      : reason === 'expiring'
        ? s.reason.expiring(booking.holdExpiresAt ? formatTime(booking.holdExpiresAt) : '')
        : s.reason[reason];

  return (
    <View style={[styles.card, urgent && styles.urgent]}>
      <Pressable
        accessibilityRole="button"
        accessibilityHint={when}
        onPress={onOpen}
        style={styles.main}
      >
        <Avatar name={booking.clientName} />
        <View style={styles.body}>
          <Text style={styles.name} numberOfLines={1}>
            {booking.clientName}
          </Text>
          <Text style={[styles.detail, urgent && styles.detailUrgent]} numberOfLines={2}>
            {urgent ? '🔔 ' : ''}
            {detail}
          </Text>
          <Text style={styles.when}>{when}</Text>
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={s.actionA11y[reason](booking.clientName)}
        onPress={onAction}
        style={({ pressed }) => [
          styles.action,
          urgent ? styles.actionPrimary : styles.actionSecondary,
          pressed && styles.pressed,
        ]}
      >
        <Text style={[styles.actionText, urgent && styles.actionTextPrimary]}>
          {s.action[reason]}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
    paddingVertical: spacing[3],
    paddingLeft: spacing[3],
    paddingRight: spacing[3],
    backgroundColor: color.surface,
    borderRadius: radius.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: color.neutral[200],
  },
  urgent: { backgroundColor: color.warningBg, borderWidth: 1, borderColor: color.warning },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing[3] },
  body: { flex: 1, gap: 2 },
  name: { ...fonts.semibold, fontSize: fontSize.base, color: color.neutral[900] },
  detail: {
    ...fonts.medium,
    fontSize: fontSize.sm,
    color: color.neutral[800],
    fontVariant: ['tabular-nums'],
  },
  detailUrgent: { color: color.warningFg },
  when: {
    ...fonts.regular,
    fontSize: fontSize.xs,
    color: color.neutral[600],
    fontVariant: ['tabular-nums'],
  },
  action: {
    minHeight: minTouch,
    minWidth: 76,
    paddingHorizontal: spacing[3],
    borderRadius: radius.button,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionPrimary: { backgroundColor: color.primary },
  actionSecondary: { backgroundColor: color.neutral[100] },
  pressed: { opacity: 0.7 },
  actionText: { ...fonts.semibold, fontSize: fontSize.sm, color: color.neutral[900] },
  actionTextPrimary: { color: color.white },
});
