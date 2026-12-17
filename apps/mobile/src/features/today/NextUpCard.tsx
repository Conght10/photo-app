import { Pressable, StyleSheet, Text, View } from 'react-native';
import { callPhone, openDirections } from '@/features/booking/contact';
import { bookingStrings } from '@/features/booking/strings';
import type { OwnerBooking } from '@/lib/booking-model';
import { formatTime } from '@/lib/datetime';
import { Card } from '@/ui/Card';
import { ContactButton, contactRowStyle } from '@/ui/ContactButton';
import { ChatIcon, PhoneIcon, PinIcon } from '@/ui/icons';
import { color, fonts, spacing, text } from '@/ui/tokens';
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
    <Card>
      <Pressable accessibilityRole="button" onPress={onOpen} style={styles.top}>
        <Text style={styles.eyebrow}>
          {s.nextUp.toUpperCase()} · {dayLabel.toUpperCase()}
        </Text>
        <View style={styles.timeRow}>
          <Text style={styles.time}>{formatTime(booking.startsAt)}</Text>
          <Text style={styles.until}>– {formatTime(booking.endsAt)}</Text>
        </View>
        <View style={styles.who}>
          <Text style={styles.name}>
            {booking.clientName} · {booking.packageName}
          </Text>
          {booking.location ? <Text style={styles.meta}>{booking.location}</Text> : null}
        </View>
      </Pressable>
      <View style={styles.actions}>
        <ContactButton
          icon={PhoneIcon}
          label={bookingStrings.call}
          accessibilityLabel={bookingStrings.callA11y(booking.clientName)}
          onPress={() => callPhone(booking.clientPhone)}
        />
        <ContactButton
          icon={ChatIcon}
          label={bookingStrings.zalo}
          accessibilityLabel={bookingStrings.zaloA11y(booking.clientName)}
          onPress={onZalo}
        />
        {booking.location ? (
          <ContactButton
            icon={PinIcon}
            label={bookingStrings.directions}
            accessibilityLabel={bookingStrings.directionsA11y(booking.location)}
            onPress={() => openDirections(booking.location ?? '')}
          />
        ) : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  top: { gap: spacing[3] },
  eyebrow: { ...text.sectionLabel, color: color.ink },
  timeRow: { flexDirection: 'row', alignItems: 'baseline', gap: spacing[2] },
  time: text.bigNumber,
  until: { ...text.numeric, ...fonts.medium, fontSize: 16, color: color.neutral[600] },
  who: { gap: 4 },
  name: { ...fonts.bold, fontSize: 17, color: color.neutral[900] },
  meta: { ...text.bodyMuted },
  actions: contactRowStyle,
});
