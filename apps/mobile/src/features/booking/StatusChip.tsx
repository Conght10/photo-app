import type { BookingStatus } from '@shotbook/shared';
import { StyleSheet, Text, View } from 'react-native';
import { color, fontSize, radius, spacing } from '@/ui/tokens';
import { bookingStrings, claimedLabel, statusLabel } from './strings';

type Tone = { fg: string; bg: string };

const TONE: Record<BookingStatus, Tone> = {
  awaiting_deposit: { fg: '#8A5800', bg: color.warningBg },
  pending_confirmation: { fg: '#8A5800', bg: color.warningBg },
  confirmed: { fg: '#146B3D', bg: color.successBg },
  completed: { fg: color.neutral[600], bg: color.neutral[100] },
  cancelled: { fg: '#A83232', bg: color.dangerBg },
  expired: { fg: color.neutral[600], bg: color.neutral[100] },
  no_show: { fg: '#A83232', bg: color.dangerBg },
};

/** Chip trạng thái: luôn có chữ, không truyền đạt chỉ bằng màu (docs/05 §6). */
export function StatusChip({
  status,
  claimed = false,
}: {
  status: BookingStatus;
  claimed?: boolean;
}) {
  const isClaimed = claimed && status === 'awaiting_deposit';
  const label = isClaimed ? claimedLabel : statusLabel[status];
  const tone = TONE[status];
  return (
    <View
      accessible
      accessibilityLabel={bookingStrings.statusA11y(label)}
      style={[styles.chip, { backgroundColor: tone.bg }, isClaimed && styles.claimed]}
    >
      <Text style={[styles.text, { color: tone.fg }]}>
        {isClaimed ? '🔔 ' : ''}
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    alignSelf: 'flex-start',
    paddingHorizontal: spacing[2],
    paddingVertical: 2,
    borderRadius: radius.pill,
  },
  claimed: { borderWidth: 1, borderColor: color.warning },
  text: { fontSize: fontSize.xs, fontWeight: '700' },
});
