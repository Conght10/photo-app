import { StyleSheet, Text, View } from 'react-native';
import { AlertIcon, CheckIcon, ClockIcon, CloseIcon, HourglassIcon, ShieldCheckIcon } from './icons';
import { commonStrings } from './strings';
import { color, fonts, radius, spacing, text } from './tokens';

export type ContentStatus =
  'pending' | 'approved' | 'rejected' | 'hidden' | 'verified' | 'resubmit' | 'not_started' | 'draft' | 'expired';

const PRESENTATION = {
  pending: { tone: 'pending', Icon: HourglassIcon },
  approved: { tone: 'success', Icon: CheckIcon },
  rejected: { tone: 'danger', Icon: CloseIcon },
  hidden: { tone: 'neutral', Icon: null },
  verified: { tone: 'success', Icon: ShieldCheckIcon },
  resubmit: { tone: 'warning', Icon: AlertIcon },
  not_started: { tone: 'neutral', Icon: null },
  draft: { tone: 'pending', Icon: ClockIcon },
  expired: { tone: 'neutral', Icon: null },
} as const;

/**
 * Chip trạng thái NỘI DUNG (ảnh mẫu, hồ sơ, xác minh; docs/20 §2.42) — bảng riêng, tách khỏi `StatusChip` (lịch chụp).
 * Cùng hình dạng StatusChip. `reason` (chỉ có nghĩa khi bị từ chối / cần nộp lại) hiện dưới chip, chữ ngắn.
 */
export function ContentStatusChip({ status, reason }: { status: ContentStatus; reason?: string }) {
  const p = PRESENTATION[status];
  const tone = color.status[p.tone];
  const label = commonStrings.contentStatus[status];
  return (
    <View
      accessible
      accessibilityLabel={commonStrings.contentStatus.a11y(label, reason)}
      style={styles.wrap}
    >
      <View style={[styles.chip, { backgroundColor: tone.bg }]}>
        {p.Icon ? <p.Icon size={14} color={tone.fg} /> : null}
        <Text style={[styles.text, { color: tone.fg }]}>{label}</Text>
      </View>
      {reason ? <Text style={styles.reason}>{reason}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignSelf: 'flex-start', gap: spacing[1] },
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
  reason: text.caption,
});
