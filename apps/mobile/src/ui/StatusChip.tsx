import type { BookingStatus } from '@shotbook/shared';
import { StyleSheet, Text, View } from 'react-native';
import {
  bookingStrings,
  statusPresentation,
  type StatusAudience,
  type StatusIconName,
} from '@/features/booking/strings';
import { BellIcon, CheckIcon, ClockIcon, CloseIcon, HourglassIcon, UserOffIcon } from './icons';
import { color, fonts, radius, spacing, text } from './tokens';

const ICONS: Record<StatusIconName, typeof BellIcon> = {
  clock: ClockIcon,
  bell: BellIcon,
  check: CheckIcon,
  hourglass: HourglassIcon,
  close: CloseIcon,
  'user-off': UserOffIcon,
};

/**
 * Chip trạng thái lịch (docs/20 §2.11): nhãn + cặp màu + icon đọc từ BẢNG TRẠNG THÁI DUY NHẤT
 * (`features/booking/strings.ts`). Luôn có chữ; `icon={false}` để ẩn icon. Không nói "đã nhận" trước khi thợ xác nhận (ADR-006).
 */
export function StatusChip({
  status,
  claimed = false,
  icon = true,
  audience = 'owner',
}: {
  status: BookingStatus;
  /** Khách đã bấm "đã chuyển" (claimedPaidAt != null) — chỉ có nghĩa khi `awaiting_deposit`. */
  claimed?: boolean;
  icon?: boolean;
  /** 'customer' = nhãn ngôi khách (docs/20 §3.3). */
  audience?: StatusAudience;
}) {
  const p = statusPresentation(status, claimed, audience);
  const tone = color.status[p.tone];
  const Icon = ICONS[p.icon];
  return (
    <View
      accessible
      accessibilityLabel={bookingStrings.statusA11y(p.label)}
      style={[styles.chip, { backgroundColor: tone.bg }]}
    >
      {icon ? <Icon size={14} color={tone.fg} /> : null}
      <Text style={[styles.text, { color: tone.fg }]}>{p.label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[1],
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[1],
    borderRadius: radius.pill,
  },
  text: { ...text.caption, ...fonts.bold },
});
