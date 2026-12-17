import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { color, minTouch, radius, spacing, text } from '@/ui/tokens';
import { authStrings as s } from './strings';

/**
 * Nút đăng nhập Google theo hướng dẫn nhận diện của Google: nền trắng, viền xám, logo "G" nhiều màu
 * nguyên bản bên trái, chữ "Tiếp tục với Google". Đứng phụ (không đen) — nút chính vẫn là email.
 */
export function GoogleButton({
  onPress,
  loading = false,
}: {
  onPress: () => void;
  loading?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={s.continueWithGoogle}
      accessibilityState={{ busy: loading, disabled: loading }}
      disabled={loading}
      onPress={onPress}
      style={({ pressed }) => [styles.base, (pressed || loading) && styles.pressed]}
    >
      {loading ? (
        <ActivityIndicator color={color.neutral[800]} />
      ) : (
        <View style={styles.row}>
          <GoogleG />
          <Text style={styles.label}>{s.continueWithGoogle}</Text>
        </View>
      )}
    </Pressable>
  );
}

/* eslint-disable no-restricted-syntax -- logo Google nguyên bản: màu thương hiệu bắt buộc theo hướng dẫn nhận diện của Google */
function GoogleG() {
  return (
    <View aria-hidden>
      <Svg width={18} height={18} viewBox="0 0 48 48">
        <Path
          fill="#EA4335"
          d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
        />
        <Path
          fill="#4285F4"
          d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
        />
        <Path
          fill="#FBBC05"
          d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
        />
        <Path
          fill="#34A853"
          d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
        />
      </Svg>
    </View>
  );
}

/* eslint-enable no-restricted-syntax */

/** Đường kẻ "hoặc" giữa Google và email. */
export function OrDivider() {
  return (
    <View style={styles.dividerRow} aria-hidden>
      <View style={styles.line} />
      <Text style={styles.or}>{s.or}</Text>
      <View style={styles.line} />
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: minTouch + 4,
    paddingHorizontal: spacing[4],
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: color.google.border,
    backgroundColor: color.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing[3] },
  label: { ...text.buttonMd, color: color.google.text },
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[3] },
  line: { flex: 1, height: 1, backgroundColor: color.divider },
  or: { ...text.secondary },
});
