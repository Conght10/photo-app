import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { customerStrings } from './customer-strings';
import { color, minTouch, spacing, text } from './tokens';

type Props = {
  /** Icon 20 màu muted (do nơi gọi dựng). */
  icon?: ReactNode;
  /** "Ngày chụp". */
  label: string;
  /** "T7 19/12 · 09:00–11:00" — chuỗi đã định dạng. */
  value: string;
  /** Giá trị là giờ/tiền → số tabular. */
  numeric?: boolean;
  /** Chữ hành động ("Sửa"/"Đổi"). */
  actionLabel?: string;
  onAction?: () => void;
};

/** Hàng tóm tắt có hành động chữ (docs/20 §2.35), đặt trong thẻ ở màn đặt lịch/xác nhận. */
export function SummaryRow({
  icon,
  label,
  value,
  numeric = false,
  actionLabel = customerStrings.summaryRow.edit,
  onAction,
}: Props) {
  return (
    <View style={styles.row}>
      {icon ? <View aria-hidden>{icon}</View> : null}
      <View accessible accessibilityLabel={`${label}: ${value}`} style={styles.text}>
        <Text style={text.caption}>{label}</Text>
        <Text style={[text.rowPrimary, numeric && text.numeric]}>{value}</Text>
      </View>
      {onAction ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${actionLabel} ${label}`}
          onPress={onAction}
          style={({ pressed }) => [styles.action, pressed && styles.pressed]}
        >
          <Text style={[text.chip, styles.actionText]}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing[3], minHeight: minTouch },
  text: { flex: 1, paddingVertical: spacing[2] },
  action: {
    minWidth: minTouch,
    minHeight: minTouch,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.5 },
  actionText: { color: color.accent },
});
