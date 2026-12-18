import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatDuration, formatTimeRange } from '@/lib/datetime';
import { customerStrings } from './customer-strings';
import { color, minTouch, radius, spacing, text } from './tokens';

const MIN_HEIGHT = 52;
/** Chiều cao mỗi giờ trống trên lịch ngày (dp). */
const DP_PER_HOUR = 32;

type Props = {
  startIso: string;
  endIso: string;
  /** Múi giờ hiển thị; mặc định Asia/Ho_Chi_Minh. */
  timeZone?: string;
  /** Chữ hành động; mặc định "+ Tạo lịch". */
  actionLabel?: string;
  onCreate?: () => void;
};

/** Khối giờ trống trên lịch ngày (docs/20 §2.37): viền đứt 1.5, cao theo thời lượng (≥ 52). Nơi gọi chỉ đưa khoảng ≥ thời lượng gói ngắn nhất. */
export function AgendaFreeSlot({
  startIso,
  endIso,
  timeZone,
  actionLabel = customerStrings.freeSlot.create,
  onCreate,
}: Props) {
  const minutes = Math.round((Date.parse(endIso) - Date.parse(startIso)) / 60_000);
  const label = customerStrings.freeSlot.free(
    formatDuration(minutes),
    formatTimeRange(startIso, endIso, timeZone),
  );
  const height = Math.max(MIN_HEIGHT, Math.round((minutes / 60) * DP_PER_HOUR));
  return (
    <View style={[styles.box, { minHeight: height }]}>
      <Text style={[text.secondary, text.numeric, styles.label]}>{label}</Text>
      {onCreate ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${actionLabel}, ${label}`}
          onPress={onCreate}
          style={({ pressed }) => [styles.action, pressed && styles.pressed]}
        >
          <Text style={[text.chip, styles.actionText]}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    paddingLeft: spacing[4],
    borderRadius: radius.inner,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: color.dashedBorder,
  },
  label: { flex: 1 },
  action: { minHeight: minTouch, justifyContent: 'center', paddingHorizontal: spacing[4] },
  pressed: { opacity: 0.5 },
  actionText: { color: color.accent },
});
