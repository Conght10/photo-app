import { formatVnd } from '@shotbook/shared';
import * as Clipboard from 'expo-clipboard';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { OwnerBooking } from '@/lib/booking-model';
import { formatTime } from '@/lib/datetime';
import { Card } from '@/ui/Card';
import { BellIcon } from '@/ui/icons';
import { color, minTouch, radius, spacing, text } from '@/ui/tokens';
import { bookingStrings as s } from './strings';

/**
 * Điểm nhấn E1 ở chi tiết lịch: khách báo đã chuyển → đúng thứ cần đối chiếu với app ngân hàng
 * (số cọc, nội dung chuyển khoản). Trạng thái đã nằm ở chip dưới tên; ở đây chỉ có lời của khách.
 * Không nói "đã thanh toán" — chỉ thợ xác nhận (ADR-006).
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
      {booking.claimedPaidAt ? (
        <View style={styles.titleRow}>
          <BellIcon size={16} color={color.warm.label} />
          <Text style={styles.title}>{s.claimedTitle(formatTime(booking.claimedPaidAt))}</Text>
        </View>
      ) : null}
      <View>
        <Text style={styles.amount}>{formatVnd(booking.depositVnd)}</Text>
        <Text style={styles.amountCaption}>{s.claimedAmountCaption}</Text>
      </View>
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
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  title: { ...text.rowPrimary, flexShrink: 1, color: color.warm.label },
  amount: text.keyNumber,
  amountCaption: { ...text.caption, color: color.warm.muted },
  codeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[2],
    padding: spacing[3],
    paddingLeft: spacing[4],
    borderRadius: radius.inner,
    backgroundColor: color.white,
  },
  codeBox: { flex: 1, gap: spacing[1] },
  codeLabel: text.caption,
  code: { ...text.cardTitle, ...text.numeric, fontWeight: text.cardTitle.fontWeight },
  copy: {
    minHeight: minTouch,
    paddingHorizontal: spacing[4],
    justifyContent: 'center',
    borderRadius: radius.pill,
    backgroundColor: color.warm.button,
  },
  pressed: { opacity: 0.7 },
  copyText: { ...text.buttonMd, color: color.neutral[900] },
  hint: { ...text.secondary, color: color.warm.body },
});
