import { formatVnd } from '@shotbook/shared';
import * as Clipboard from 'expo-clipboard';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { OwnerBooking } from '@/lib/booking-model';
import { formatTime } from '@/lib/datetime';
import { color, fontSize, fonts, minTouch, radius, spacing } from '@/ui/tokens';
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
    <View style={styles.panel} accessibilityRole="summary">
      <Text style={styles.title}>🔔 {s.claimedTitle}</Text>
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
      {booking.claimedPaidAt ? (
        <Text style={styles.hint}>{s.claimedAt(formatTime(booking.claimedPaidAt))}</Text>
      ) : null}
      <Text style={styles.hint}>{s.claimedHint}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    gap: spacing[2],
    padding: spacing[4],
    borderRadius: radius.card,
    backgroundColor: color.warningBg,
    borderWidth: 1,
    borderColor: color.warning,
  },
  title: { ...fonts.semibold, fontSize: fontSize.sm, color: color.warningFg },
  amount: {
    ...fonts.display,
    fontSize: 32,
    lineHeight: 40,
    color: color.neutral[900],
    fontVariant: ['tabular-nums'],
  },
  codeRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  codeBox: { flex: 1, padding: spacing[2], borderRadius: 8, backgroundColor: color.surface },
  codeLabel: { ...fonts.regular, fontSize: fontSize.xs, color: color.neutral[600] },
  code: { ...fonts.bold, fontSize: fontSize.lg, letterSpacing: 1.5, color: color.neutral[900] },
  copy: {
    minHeight: minTouch,
    paddingHorizontal: spacing[3],
    justifyContent: 'center',
    borderRadius: radius.button,
    backgroundColor: color.surface,
  },
  pressed: { opacity: 0.7 },
  copyText: { ...fonts.semibold, fontSize: fontSize.sm, color: color.neutral[900] },
  hint: { ...fonts.regular, fontSize: fontSize.sm, color: color.neutral[800] },
});
