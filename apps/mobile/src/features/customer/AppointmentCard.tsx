import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { CustomerBookingListItem } from '@/data/customer-types';
import { customerStatusLabel, customerClaimedLabel } from '@/features/booking/strings';
import { formatWhen } from '@/lib/datetime';
import { Avatar } from '@/ui/Avatar';
import { Card } from '@/ui/Card';
import { StatusChip } from '@/ui/StatusChip';
import { color, radius, spacing, text } from '@/ui/tokens';
import { formatHoldDeadline } from './hold-time';
import { customerScreenStrings } from './strings';

const s = customerScreenStrings.appointments;

/** Thẻ lịch hẹn ở K7: tên thợ, gói, giờ, chip ngôi khách; "Giữ đến" chỉ khi chờ cọc; không hiện tiền. */
export function AppointmentCard({
  item,
  onPress,
}: {
  item: CustomerBookingListItem;
  onPress: () => void;
}) {
  const when = formatWhen(item.startsAt, item.endsAt);
  const claimed = item.clientClaimedPaid && item.status === 'awaiting_deposit';
  const label = claimed ? customerClaimedLabel : customerStatusLabel[item.status];
  const waitingDeposit = item.status === 'awaiting_deposit' && !claimed && item.holdExpiresAt;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={s.cardA11y(item.photographer.displayName, item.packageName, when, label)}
      onPress={onPress}
      style={({ pressed }) => [styles.press, pressed && styles.pressed]}
    >
      <Card>
        <View style={styles.row}>
          <Avatar name={item.photographer.displayName} size={56} />
          <View style={styles.texts}>
            <Text style={text.cardTitle} numberOfLines={1}>
              {item.photographer.displayName}
            </Text>
            <Text style={[text.secondary, styles.muted]} numberOfLines={1}>
              {item.packageName}
            </Text>
            <Text style={[text.rowPrimary, text.numeric]}>{when}</Text>
          </View>
        </View>
        <View style={styles.chips}>
          <StatusChip status={item.status} claimed={claimed} audience="customer" />
          {waitingDeposit ? (
            <Text style={[text.caption, text.numeric]}>
              {s.holdUntil(formatHoldDeadline(item.holdExpiresAt ?? ''))}
            </Text>
          ) : null}
        </View>
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  press: { borderRadius: radius.card },
  pressed: { opacity: 0.85 },
  row: { flexDirection: 'row', gap: spacing[3], alignItems: 'center' },
  texts: { flex: 1, gap: 2 },
  muted: { color: color.neutral[600] },
  chips: { flexDirection: 'row', alignItems: 'center', gap: spacing[2], flexWrap: 'wrap' },
});
