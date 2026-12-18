import { Pressable, StyleSheet, Text, View } from 'react-native';
import { customerStrings } from './customer-strings';
import { ShieldCheckIcon } from './icons';
import { color, minTouch, spacing, text } from './tokens';

type Props = {
  /** `sm` (16) cạnh tên trên thẻ thợ; `md` (18) ở trang thợ. */
  size?: 'sm' | 'md';
  label?: string;
  /** Có thì bấm được (mở Sheet giải thích Shotbook đã kiểm gì và không kiểm gì); vùng chạm 44 nhờ hitSlop. */
  onPress?: () => void;
};

/** Huy hiệu "Đã xác minh" (docs/20 §2.34): icon + chữ accent. Chỉ hiện khi thợ qua xác minh thật; không có huy hiệu nào khác. */
export function VerifiedBadge({
  size = 'md',
  label = customerStrings.verified.label,
  onPress,
}: Props) {
  const body = (
    <>
      <ShieldCheckIcon size={size === 'sm' ? 16 : 18} color={color.accent} />
      <Text style={[text.chip, styles.label]}>{label}</Text>
    </>
  );
  if (!onPress) {
    return (
      <View accessible accessibilityLabel={label} style={styles.row}>
        {body}
      </View>
    );
  }
  const slop = Math.max(0, (minTouch - 24) / 2);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={customerStrings.verified.a11yHint}
      hitSlop={{ top: slop, bottom: slop, left: slop, right: slop }}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing[1] },
  label: { color: color.accent },
  pressed: { opacity: 0.6 },
});
