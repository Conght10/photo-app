import type { BookingStatus } from '@shotbook/shared';
import { StyleSheet, Text, View } from 'react-native';
import { color, fontSize, radius, spacing, fonts } from '@/ui/tokens';
import { bookingStrings, claimedLabel, statusLabel } from './strings';

type Tone = { fg: string; bg: string };

const TONE: Record<BookingStatus, Tone> = {
  awaiting_deposit: { fg: color.warningFg, bg: color.warningBg },
  pending_confirmation: { fg: color.warningFg, bg: color.warningBg },
  confirmed: { fg: color.successFg, bg: color.successBg },
  completed: { fg: color.neutral[600], bg: color.neutral[100] },
  cancelled: { fg: color.dangerFg, bg: color.dangerBg },
  expired: { fg: color.neutral[600], bg: color.neutral[100] },
  no_show: { fg: color.dangerFg, bg: color.dangerBg },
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
  text: { ...fonts.bold, fontSize: fontSize.xs },
});
