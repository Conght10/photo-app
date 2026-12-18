import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { color, fonts, radius, spacing } from './tokens';

const LENGTH = 6;

/**
 * Ô mã 6 số dạng ô rời. Một TextInput trong suốt phủ lên các ô nên vẫn dán được, tự điền
 * mã từ SMS/email (oneTimeCode) và trình đọc màn hình đọc như một ô nhập bình thường.
 */
export function OtpInput({
  label,
  value,
  onChange,
  invalid = false,
  autoFocus = false,
}: {
  label: string;
  value: string;
  onChange: (code: string) => void;
  invalid?: boolean;
  autoFocus?: boolean;
}) {
  const [focused, setFocused] = useState(autoFocus);
  return (
    <View style={styles.row}>
      {Array.from({ length: LENGTH }, (_, i) => {
        const active = focused && i === Math.min(value.length, LENGTH - 1);
        return (
          <View
            key={i}
            aria-hidden
            style={[
              styles.box,
              value[i] !== undefined && styles.filled,
              active && styles.active,
              invalid && styles.invalid,
            ]}
          >
            <Text style={styles.digit}>{value[i] ?? ''}</Text>
          </View>
        );
      })}
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={(t) => onChange(t.replace(/\D/g, '').slice(0, LENGTH))}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        maxLength={LENGTH}
        autoFocus={autoFocus}
        caretHidden
        style={styles.hiddenInput}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing[2], justifyContent: 'space-between' },
  box: {
    flex: 1,
    maxWidth: 52,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.inner,
    borderWidth: 1,
    borderColor: color.divider,
    backgroundColor: color.secondary,
  },
  filled: { borderColor: color.neutral[400], backgroundColor: color.white },
  active: { borderColor: color.accent, borderWidth: 2, backgroundColor: color.white },
  invalid: { borderColor: color.status.danger.fg },
  digit: {
    ...fonts.bold,
    fontSize: 24,
    color: color.neutral[900],
    fontVariant: ['tabular-nums'],
  },
  hiddenInput: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    opacity: 0.01,
    color: 'transparent',
  },
});
