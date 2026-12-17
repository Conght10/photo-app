import { formatVnd } from '@shotbook/shared';
import * as Clipboard from 'expo-clipboard';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { OwnerBooking } from '@/lib/booking-model';
import { formatTime } from '@/lib/datetime';
import { Card } from '@/ui/Card';
import { BellIcon } from '@/ui/icons';
import { color, fonts, minTouch, radius, spacing, text } from '@/ui/tokens';
import { bookingStrings as s } from './strings';

/**
 * Điểm nhấn E1 ở M5: khách báo đã chuyển → hiện đúng thứ cần đối chiếu với app ngân hàng
 * (số cọc, mã nội dung CK, giờ báo). Không nói "đã thanh toán" — chỉ thợ xác nhận (ADR-006).
 */
export function ClaimedPanel({
  booking,
  onCopied,
}: {
  booking: OwnerBooking;
  onCopied: () => void;
}) {
  return (
    <Card variant="claimed">
      <View style={styles.titleRow}>
        <BellIcon size={16} color={color.warm.label} />
        <Text style={styles.title}>{s.claimedTitle}</Text>
      </View>
      {booking.claimedPaidAt ? (
        <Text style={styles.at}>{s.claimedAt(formatTime(booking.claimedPaidAt))}</Text>
      ) : null}
      <Text style={styles.amount}>{formatVnd(booking.depositVnd)}</Text>
      <View style={styles.codeRow}>
        <View style={styles.codeBox}>
          <Text style={styles.codeLabel}>{s.transferCode}</Text>
          <Text style={styles.code} selectable>
            {booking.depositCode}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={s.copyCode}
          onPress={() => {
            void Clipboard.setStringAsync(booking.depositCode).then(onCopied);
          }}
          style={({ pressed }) => [styles.copy, pressed && styles.pressed]}
        >
          <Text style={styles.copyText}>{s.copyCode}</Text>
        </Pressable>
      </View>
      <Text style={styles.hint}>{s.claimedHint}</Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  title: { ...text.sectionLabel, color: color.warm.label },
  at: { ...text.bodyMuted, color: color.warm.muted },
  amount: { ...text.bigNumber, fontSize: 36, lineHeight: 40 },
  codeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
    padding: 10,
    paddingLeft: 14,
    borderRadius: radius.inner,
    backgroundColor: color.white,
  },
  codeBox: { flex: 1, gap: 2 },
  codeLabel: { ...text.bodyMuted, fontSize: 12, lineHeight: 16 },
  code: {
    ...fonts.display,
    fontSize: 18,
    lineHeight: 24,
    letterSpacing: 0.7,
    color: color.neutral[900],
  },
  copy: {
    minHeight: minTouch,
    paddingHorizontal: spacing[4],
    justifyContent: 'center',
    borderRadius: radius.pill,
    backgroundColor: color.warm.button,
  },
  pressed: { opacity: 0.7 },
  copyText: { ...fonts.semibold, fontSize: 14, color: color.neutral[900] },
  hint: { ...fonts.medium, fontSize: 14, lineHeight: 20, color: color.warm.body },
});
