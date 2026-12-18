import { Pressable, StyleSheet, Text, View } from 'react-native';
import { color, fonts, minTouch, radius, spacing, text } from './tokens';

type Option<T extends string> = { value: T; label: string; disabled?: boolean };

/**
 * Nhóm lựa chọn dạng chip pill (thay radio): chọn = ink/trắng, chưa chọn = xám lá (`color.secondary`), vô hiệu = disabledBg/disabledFg.
 * Vô hiệu cả nhóm (`disabled`) hoặc từng lựa chọn (`option.disabled`). Vùng chạm ≥ 44.
 */
export function Choice<T extends string>({
  options,
  value,
  onChange,
  label,
  disabled = false,
}: {
  options: readonly Option<T>[];
  value: T | null;
  onChange: (value: T) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.row}>
      {options.map((o) => {
        const selected = o.value === value;
        const off = disabled || o.disabled === true;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityState={{ selected, disabled: off }}
            disabled={off}
            onPress={() => onChange(o.value)}
            style={[styles.option, selected && styles.selected, off && styles.disabled]}
          >
            <Text style={[styles.text, selected && styles.selectedText, off && styles.disabledText]}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2] },
  option: {
    minHeight: minTouch,
    paddingHorizontal: spacing[4],
    justifyContent: 'center',
    borderRadius: radius.pill,
    backgroundColor: color.secondary,
  },
  selected: { backgroundColor: color.ink },
  disabled: { backgroundColor: color.disabledBg },
  text: {
    ...text.chip,
    color: color.neutral[900],
    fontVariant: ['tabular-nums'],
  },
  selectedText: { ...fonts.bold, color: color.white },
  disabledText: { color: color.disabledFg },
});
