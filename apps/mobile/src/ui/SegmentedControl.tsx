import { Pressable, StyleSheet, Text, View } from 'react-native';
import { color, controlSize, fonts, radius, shadows, spacing, text } from './tokens';

type Option<T extends string> = { value: T; label: string };

/**
 * Chọn một trong 2–3 đoạn (docs/20 §2.39), vd. Tuần/Tháng. Pill nền xám lá; đoạn chọn = nền trắng + bóng thẻ + chữ đậm.
 * Cao 36 (`controlSize.segment`), vùng chạm 44 nhờ `hitSlop`.
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
}: {
  options: readonly Option<T>[];
  value: T;
  onChange: (value: T) => void;
  accessibilityLabel: string;
}) {
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
      style={styles.track}
    >
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            hitSlop={{ top: spacing[2], bottom: spacing[2] }}
            onPress={() => onChange(o.value)}
            style={[styles.segment, selected && styles.selected]}
          >
            <Text style={[styles.text, selected && styles.selectedText]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    height: controlSize.segment,
    flexDirection: 'row',
    padding: spacing[1],
    borderRadius: radius.pill,
    backgroundColor: color.secondary,
  },
  segment: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing[3],
    borderRadius: radius.pill,
  },
  selected: { backgroundColor: color.card.solid, ...shadows.cardOpaque },
  text: { ...text.chip, color: color.neutral[600] },
  selectedText: { ...fonts.bold, color: color.accent },
});
