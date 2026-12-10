import { Pressable, StyleSheet, Text, View } from 'react-native';
import { color, fontSize, minTouch, radius, spacing, fonts } from './tokens';

type Option<T extends string> = { value: T; label: string };

/** Nhóm lựa chọn dạng nút (thay radio) — vùng chạm ≥ 44px. */
export function Choice<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: readonly Option<T>[];
  value: T | null;
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.row}>
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            onPress={() => onChange(o.value)}
            style={[styles.option, selected && styles.selected]}
          >
            <Text style={[styles.text, selected && styles.selectedText]}>{o.label}</Text>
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
    paddingHorizontal: spacing[3],
    justifyContent: 'center',
    borderRadius: radius.button,
    borderWidth: 1,
    borderColor: color.neutral[200],
    backgroundColor: color.white,
  },
  selected: { borderColor: color.primary, backgroundColor: color.primary },
  text: { ...fonts.regular, fontSize: fontSize.sm, color: color.neutral[800] },
  selectedText: { ...fonts.semibold, color: color.white },
});
