import { Pressable, StyleSheet, Text, View } from 'react-native';
import { callPhone, openDirections } from '@/features/booking/contact';
import { bookingStrings } from '@/features/booking/strings';
import type { OwnerBooking } from '@/lib/booking-model';
import { formatTime } from '@/lib/datetime';
import { Button } from '@/ui/Button';
import { color, fontSize, fonts, spacing } from '@/ui/tokens';
import { todayStrings as s } from './strings';

/** Điểm nhấn E2 (docs/19 §3): buổi chụp tiếp theo — giờ lớn + liên hệ/chỉ đường trong 1 chạm. */
export function NextUpCard({
  booking,
  dayLabel,
  onOpen,
  onZalo,
}: {
  booking: OwnerBooking;
  dayLabel: string;
  onOpen: () => void;
  onZalo: () => void;
}) {
  return (
    <View style={styles.card}>
      <Pressable accessibilityRole="button" onPress={onOpen} style={styles.top}>
        <Text style={styles.eyebrow}>
          {s.nextUp.toUpperCase()} · {dayLabel.toUpperCase()}
        </Text>
        <View style={styles.timeRow}>
          <Text style={styles.time}>{formatTime(booking.startsAt)}</Text>
          <Text style={styles.until}>– {formatTime(booking.endsAt)}</Text>
        </View>
        <Text style={styles.name}>{booking.clientName}</Text>
        <Text style={styles.meta}>
          {booking.packageName}
          {booking.location ? ` · ${booking.location}` : ''}
        </Text>
      </Pressable>
      <View style={styles.actions}>
        <View style={styles.action}>
          <Button
            variant="secondary"
            label={bookingStrings.call}
            accessibilityLabel={bookingStrings.callA11y(booking.clientName)}
            onPress={() => callPhone(booking.clientPhone)}
          />
        </View>
        <View style={styles.action}>
          <Button
            variant="secondary"
            label={bookingStrings.zalo}
            accessibilityLabel={bookingStrings.zaloA11y(booking.clientName)}
            onPress={onZalo}
          />
        </View>
        {booking.location ? (
          <View style={styles.action}>
            <Button
              variant="secondary"
              label={bookingStrings.directions}
              accessibilityLabel={bookingStrings.directionsA11y(booking.location)}
              onPress={() => openDirections(booking.location ?? '')}
            />
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing[3],
    padding: spacing[4],
    backgroundColor: color.surface,
    borderRadius: 16,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  },
  top: { gap: 2 },
  eyebrow: {
    ...fonts.semibold,
    fontSize: fontSize.xs,
    letterSpacing: 1,
    color: color.neutral[600],
  },
  timeRow: { flexDirection: 'row', alignItems: 'baseline', gap: spacing[2] },
  time: {
    ...fonts.display,
    fontSize: 40,
    lineHeight: 48,
    color: color.neutral[900],
    fontVariant: ['tabular-nums'],
  },
  until: {
    ...fonts.medium,
    fontSize: fontSize.base,
    color: color.neutral[600],
    fontVariant: ['tabular-nums'],
  },
  name: { ...fonts.semibold, fontSize: fontSize.lg, color: color.neutral[900] },
  meta: { ...fonts.regular, fontSize: fontSize.sm, color: color.neutral[600] },
  actions: { flexDirection: 'row', gap: spacing[2] },
  action: { flex: 1 },
});
