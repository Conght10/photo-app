import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';
import { color, fontSize, minTouch, radius, spacing, fonts } from './tokens';

/**
 * primary: tối đa một nút trong vùng nhìn thấy · secondary: nền xám · ghost: chữ xanh (điều hướng phụ)
 * dangerText: huỷ/xoá — chữ đỏ, không bao giờ là nút chính (docs/19 §4) · danger: chỉ trong hộp xác nhận.
 */
export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost' | 'dangerText';

type Props = {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  loading?: boolean;
  accessibilityLabel?: string;
  /** Nút co theo nội dung thay vì chiếm hết chiều ngang. */
  compact?: boolean;
};

const BG: Record<ButtonVariant, string> = {
  primary: color.primary,
  secondary: color.neutral[100],
  danger: color.danger,
  ghost: 'transparent',
  dangerText: 'transparent',
};
const FG: Record<ButtonVariant, string> = {
  primary: color.white,
  secondary: color.neutral[800],
  danger: color.white,
  ghost: color.link,
  dangerText: color.dangerFg,
};

export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  accessibilityLabel,
  compact = false,
}: Props) {
  const inactive = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        { backgroundColor: BG[variant] },
        compact && styles.compact,
        (pressed || inactive) && styles.dim,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={FG[variant]} />
      ) : (
        <Text style={[styles.label, { color: FG[variant] }]}>{label}</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: minTouch + 4,
    paddingHorizontal: spacing[4],
    borderRadius: radius.button,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compact: { alignSelf: 'flex-start', minHeight: minTouch },
  dim: { opacity: 0.6 },
  label: { ...fonts.semibold, fontSize: fontSize.base, textAlign: 'center' },
});
