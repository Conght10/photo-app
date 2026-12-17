import { formatVnd } from '@shotbook/shared';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { bookingStrings } from '@/features/booking/strings';
import { formatDayShort, formatTime, formatTimeRange, toLocalDate } from '@/lib/datetime';
import type { NeedsActionItem } from '@/lib/needs-action';
import { Avatar } from '@/ui/Avatar';
import { Card } from '@/ui/Card';
import { color, fonts, minTouch, radius, spacing, text } from '@/ui/tokens';
import { todayStrings as s } from './strings';

type Props = {
  item: NeedsActionItem;
  onOpen: () => void;
  onAction: () => void;
  /** Hàng cuối trong thẻ gộp: bỏ đường kẻ dưới (chỉ áp cho hàng thường, không phải E1). */
  last?: boolean;
};

/**
 * Việc cần làm (docs/19 §4). "Khách báo đã chuyển" là điểm nhấn E1: thẻ ấm riêng, SỐ CỌC + MÃ NỘI DUNG CK để đối chiếu
 * trong app ngân hàng + nút Xác nhận ngay trên thẻ (không hiện tổng tiền). Việc khác là hàng gọn: đặt nhiều hàng
 * trong MỘT `Card` ở nơi dùng.
 */
export function NeedsActionCard({ item, onOpen, onAction, last = false }: Props) {
  const { booking, reason } = item;
  const when = `${formatDayShort(toLocalDate(booking.startsAt))} · ${formatTimeRange(booking.startsAt, booking.endsAt)}`;

  if (reason === 'claimed') {
    return (
      <Card variant="claimed">
        <View style={styles.claimedHead}>
          <Text style={styles.claimedLabel}>{s.claimedLabel}</Text>
          {booking.claimedPaidAt ? (
            <Text style={styles.claimedTime}>{formatTime(booking.claimedPaidAt)}</Text>
          ) : null}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityHint={when}
          onPress={onOpen}
          style={styles.who}
        >
          <Avatar name={booking.clientName} size={44} tone="warm" />
          <View style={styles.body}>
            <Text style={styles.name} numberOfLines={1}>
              {booking.clientName}
            </Text>
            <Text style={styles.claimedSub} numberOfLines={2}>
              {s.claimedSub(booking.packageName)}
            </Text>
          </View>
        </Pressable>
        <View style={styles.inner}>
          <View style={styles.body}>
            <Text style={styles.amount}>{formatVnd(booking.depositVnd)}</Text>
            <Text style={styles.code}>
              {bookingStrings.transferCode} <Text style={styles.codeValue}>{booking.depositCode}</Text>
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={s.actionA11y.claimed(booking.clientName)}
            onPress={onAction}
            style={({ pressed }) => [styles.confirm, pressed && styles.confirmPressed]}
          >
            <Text style={styles.confirmText}>{s.action.claimed}</Text>
          </Pressable>
        </View>
      </Card>
    );
  }

  const detail =
    reason === 'expiring'
      ? s.reason.expiring(booking.holdExpiresAt ? formatTime(booking.holdExpiresAt) : '')
      : s.reason[reason];

  return (
    <View style={[styles.row, !last && styles.line]}>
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
          <Text style={styles.detail} numberOfLines={2}>
            {detail}
          </Text>
          <Text style={styles.when}>{when}</Text>
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={s.actionA11y[reason](booking.clientName)}
        onPress={onAction}
        style={({ pressed }) => [styles.action, pressed && styles.actionPressed]}
      >
        <Text style={styles.actionText}>{s.action[reason]}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  claimedHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  claimedLabel: { ...text.sectionLabel, color: color.warm.label },
  claimedTime: { ...text.numeric, fontSize: 13, color: color.warm.muted },
  who: { flexDirection: 'row', alignItems: 'center', gap: spacing[3] },
  claimedSub: { ...text.bodyMuted, color: color.warm.body },
  inner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    padding: 12,
    paddingLeft: 14,
    borderRadius: radius.inner,
    backgroundColor: color.white,
  },
  amount: { ...fonts.display, fontSize: 22, lineHeight: 28, fontVariant: ['tabular-nums'], color: color.neutral[900] },
  code: { ...text.bodyMuted, fontSize: 13, lineHeight: 18 },
  codeValue: { ...fonts.bold, color: color.neutral[900] },
  confirm: {
    minHeight: minTouch,
    paddingHorizontal: 20,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.ink,
  },
  confirmPressed: { backgroundColor: color.inkPressed },
  confirmText: { ...fonts.bold, fontSize: 15, color: color.white },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], paddingVertical: 12 },
  line: { borderBottomWidth: 1, borderBottomColor: color.divider },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing[3] },
  body: { flex: 1, gap: 2 },
  name: { ...fonts.bold, fontSize: 16, color: color.neutral[900] },
  detail: { ...fonts.semibold, fontSize: 14, color: color.neutral[900] },
  when: { ...text.bodyMuted, fontSize: 13, lineHeight: 18, fontVariant: ['tabular-nums'] },
  action: {
    minHeight: minTouch,
    minWidth: 64,
    paddingHorizontal: spacing[4],
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.secondary,
  },
  actionPressed: { backgroundColor: color.divider },
  actionText: { ...fonts.semibold, fontSize: 14, color: color.neutral[900] },
});
