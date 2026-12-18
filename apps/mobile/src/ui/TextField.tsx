import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { color, fonts, minTouch, radius, spacing, text } from './tokens';

type Props = Omit<TextInputProps, 'style' | 'accessibilityLabel' | 'editable'> & {
  label: string;
  error?: string | null;
  hint?: string;
  /** Hậu tố cố định bên phải trong ô (vd. "₫"). */
  suffix?: string;
  /** Vô hiệu: mờ, không gõ được. */
  disabled?: boolean;
  /** Chữ số tabular (tiền, giờ). */
  numeric?: boolean;
};

/** Ô nhập có nhãn; lỗi hiển thị ngay dưới ô (docs/05 §3). Nền xám lá (`color.secondary`) bo 16, đặt được trong thẻ. */
export function TextField({ label, error, hint, suffix, disabled = false, numeric = false, ...input }: Props) {
  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{label}</Text>
      <View>
        <TextInput
          accessibilityLabel={label}
          accessibilityState={{ disabled }}
          placeholderTextColor={color.disabledFg}
          editable={!disabled}
          style={[
            styles.input,
            numeric ? styles.numeric : null,
            suffix ? styles.inputWithSuffix : null,
            disabled ? styles.inputDisabled : null,
            error ? styles.inputError : null,
          ]}
          {...input}
        />
        {suffix ? (
          <Text style={styles.suffix} pointerEvents="none" importantForAccessibility="no">
            {suffix}
          </Text>
        ) : null}
      </View>
      {error ? (
        <Text style={styles.error} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : hint ? (
        <Text style={styles.hint}>{hint}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  label: { ...text.chip, color: color.neutral[900] },
  input: {
    ...fonts.regular,
    minHeight: minTouch + 4,
    borderWidth: 1,
    borderColor: color.border.input,
    borderRadius: radius.inner,
    paddingHorizontal: spacing[4],
    ...text.body,
    color: color.neutral[900],
    backgroundColor: color.secondary,
  },
  numeric: { fontVariant: ['tabular-nums'] },
  inputWithSuffix: { paddingRight: spacing[10] },
  inputDisabled: { backgroundColor: color.disabledBg, color: color.disabledFg },
  inputError: { borderColor: color.border.inputError },
  suffix: {
    ...text.body,
    position: 'absolute',
    right: spacing[4],
    top: 0,
    bottom: 0,
    textAlignVertical: 'center',
    lineHeight: minTouch + 4,
    color: color.neutral[600],
  },
  error: { ...text.secondary, color: color.status.danger.fg },
  hint: { ...text.caption },
});
