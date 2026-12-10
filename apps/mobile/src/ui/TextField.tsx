import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { color, fontSize, minTouch, radius, spacing, fonts } from './tokens';

type Props = Omit<TextInputProps, 'style' | 'accessibilityLabel'> & {
  label: string;
  error?: string | null;
  hint?: string;
};

/** Ô nhập có nhãn; lỗi hiển thị ngay dưới ô (docs/05 §3). */
export function TextField({ label, error, hint, ...input }: Props) {
  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={color.neutral[400]}
        style={[styles.input, error ? styles.inputError : null]}
        {...input}
      />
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
  wrap: { gap: spacing[1] },
  label: { ...fonts.semibold, color: color.neutral[800], fontSize: fontSize.sm },
  input: {
    ...fonts.regular,
    minHeight: minTouch,
    borderWidth: 1,
    borderColor: color.neutral[200],
    borderRadius: radius.card,
    paddingHorizontal: spacing[3],
    fontSize: fontSize.base,
    color: color.neutral[900],
    backgroundColor: color.white,
  },
  inputError: { borderColor: color.danger },
  error: { ...fonts.regular, color: color.danger, fontSize: fontSize.sm },
  hint: { ...fonts.regular, color: color.neutral[600], fontSize: fontSize.sm },
});
