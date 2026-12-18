import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { color, fonts, minTouch, radius, spacing, text } from './tokens';

type Option<T extends string> = { value: T; label: string; count?: number };

/**
 * Hàng chip lọc cuộn ngang, có số đếm tuỳ chọn ("Chờ cọc 2"); chọn = ink/trắng (docs/20 §2.39).
 * `mode="single"` (mặc định): một lựa chọn, chạm chip đang chọn thì giữ nguyên (đặt chip "Tất cả" làm mặc định).
 * `mode="multiple"`: chạm để bật/tắt từng chip. `value` luôn là mảng.
 */
export function FilterChips<T extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
  mode = 'single',
}: {
  options: readonly Option<T>[];
  value: readonly T[];
  onChange: (next: T[]) => void;
  accessibilityLabel: string;
  mode?: 'single' | 'multiple';
}) {
  const multiple = mode === 'multiple';
  const toggle = (v: T) => {
    if (!multiple) return onChange([v]);
    onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v]);
  };
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityLabel={accessibilityLabel}
      contentContainerStyle={styles.row}
    >
      {options.map((o) => {
        const selected = value.includes(o.value);
        const label = o.count === undefined ? o.label : `${o.label} ${o.count}`;
        return (
          <Pressable
            key={o.value}
            accessibilityRole={multiple ? 'checkbox' : 'radio'}
            accessibilityLabel={label}
            accessibilityState={multiple ? { checked: selected } : { selected }}
            onPress={() => toggle(o.value)}
            style={[styles.chip, selected && styles.selected]}
          >
            <Text style={[styles.text, selected && styles.selectedText]}>{o.label}</Text>
            {o.count === undefined ? null : (
              <Text style={[styles.count, selected && styles.selectedText]}>{o.count}</Text>
            )}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing[2] },
  chip: {
    minHeight: minTouch,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[1],
    paddingHorizontal: spacing[4],
    borderRadius: radius.pill,
    backgroundColor: color.secondary,
  },
  selected: { backgroundColor: color.ink },
  text: { ...text.chip, color: color.neutral[900] },
  count: { ...text.chip, ...fonts.bold, color: color.accent, fontVariant: ['tabular-nums'] },
  selectedText: { color: color.white },
});
