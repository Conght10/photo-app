import { type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { BackButton, TOP_BAR_PADDING_X } from './BackButton';
import { color, minTouch, text } from './tokens';

/**
 * Thanh trên cùng tự vẽ (thay header gốc của Stack — docs/19 §4): trái = `BackButton` (chỉ icon),
 * phải = tối đa MỘT hành động chữ nhỏ màu ink (`TopBarAction`: "Để sau", "Xong"…). Không có tiêu đề.
 */
export function ScreenTopBar({
  back,
  backLabel,
  right,
}: {
  /** `true` = quay lại mặc định; hàm = hành vi riêng (vd. về bước trước); không truyền = không có nút quay lại. */
  back?: boolean | (() => void);
  backLabel?: string;
  right?: ReactNode;
}) {
  return (
    <View style={styles.bar}>
      <View style={styles.side}>
        {back ? (
          <BackButton
            {...(typeof back === 'function' ? { onPress: back } : {})}
            {...(backLabel ? { label: backLabel } : {})}
          />
        ) : null}
      </View>
      {right ? <View style={styles.right}>{right}</View> : null}
    </View>
  );
}

/** Hành động chữ nhỏ ở góc phải thanh trên cùng; vùng chạm 44px. */
export function TopBarAction({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [styles.action, pressed && styles.pressed]}
    >
      <Text style={styles.actionText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    height: minTouch,
    paddingHorizontal: TOP_BAR_PADDING_X,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  side: { flexDirection: 'row', alignItems: 'center' },
  right: { flexDirection: 'row', alignItems: 'center', marginRight: -12 },
  action: {
    minHeight: minTouch,
    minWidth: minTouch,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.5 },
  actionText: { ...text.chip, color: color.accent },
});
