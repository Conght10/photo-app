import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';
import { color, minTouch, radius, shadows, spacing, text } from './tokens';

/**
 * primary: pill ink, tối đa một nút trong vùng nhìn thấy · secondary: pill xám lá (`color.secondary`) · ghost: chữ accent (điều hướng phụ)
 * dangerText: huỷ/xoá — chữ đỏ, không bao giờ là nút chính (docs/19 §4) · danger: chỉ trong hộp xác nhận.
 */
export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost' | 'dangerText';

type Props = {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  /** `lg` = 56, cho nút chính trong `BottomBar`; mặc định 44. */
  size?: 'md' | 'lg';
  disabled?: boolean;
  loading?: boolean;
  accessibilityLabel?: string;
  /** Nút co theo nội dung thay vì chiếm hết chiều ngang. */
  compact?: boolean;
};

const BG: Record<ButtonVariant, string> = {
  primary: color.ink,
  secondary: color.secondary,
  danger: color.danger,
  ghost: 'transparent',
  dangerText: 'transparent',
};
const BG_PRESSED: Record<ButtonVariant, string> = {
  primary: color.inkPressed,
  secondary: color.divider,
  danger: color.danger,
  ghost: 'transparent',
  dangerText: 'transparent',
};
const FG: Record<ButtonVariant, string> = {
  primary: color.white,
  secondary: color.neutral[900],
  danger: color.white,
  ghost: color.accent,
  dangerText: color.status.danger.fg,
};

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  disabled = false,
  loading = false,
  accessibilityLabel,
  compact = false,
}: Props) {
  const inactive = disabled || loading;
  const plain = variant === 'ghost' || variant === 'dangerText';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        size === 'lg' && styles.lg,
        size === 'lg' && variant === 'primary' && styles.lgShadow,
        { backgroundColor: pressed ? BG_PRESSED[variant] : BG[variant] },
        compact && styles.compact,
        pressed && plain && styles.dim,
        disabled && !loading && styles.disabled,
        loading && styles.dim,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={FG[variant]} />
      ) : (
        <Text
          style={[
            styles.label,
            size === 'lg' && styles.labelLg,
            { color: disabled ? color.disabledFg : FG[variant] },
          ]}
        >
          {label}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: minTouch,
    paddingHorizontal: spacing[4],
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lg: { minHeight: 56 },
  /** Nút chính nổi một mình trên dải mờ của BottomBar (nền đặc nên elevation Android an toàn). */
  lgShadow: { ...shadows.glass },
  compact: { alignSelf: 'flex-start' },
  dim: { opacity: 0.6 },
  disabled: { backgroundColor: color.disabledBg },
  label: { ...text.buttonMd, textAlign: 'center' },
  labelLg: { ...text.buttonLg },
});
