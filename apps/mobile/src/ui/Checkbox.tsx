import { Pressable, StyleSheet, Text, View } from 'react-native';
import { color, fonts, minTouch, spacing, text } from './tokens';

/** Hàng checkbox ≥ 44. `hint` = dòng phụ mờ; `trailing` = giá trị bên phải (vd. số tiền cọc). */
export function Checkbox({
  label,
  checked,
  onChange,
  hint,
  trailing,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  hint?: string;
  trailing?: string;
}) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={label}
      onPress={() => onChange(!checked)}
      style={styles.row}
    >
      <View style={[styles.box, checked && styles.boxOn]}>
        {checked ? <Text style={styles.tick}>✓</Text> : null}
      </View>
      <View style={styles.texts}>
        <Text style={styles.label}>{label}</Text>
        {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      </View>
      {trailing ? <Text style={styles.trailing}>{trailing}</Text> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: minTouch, flexDirection: 'row', alignItems: 'center', gap: spacing[3] },
  box: {
    width: 24,
    height: 24,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: color.neutral[400],
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.white,
  },
  boxOn: { borderColor: color.status.success.fg, backgroundColor: color.status.success.fg },
  tick: { ...fonts.bold, color: color.white, fontSize: 14 },
  texts: { flex: 1, gap: 2 },
  label: { ...text.body, ...fonts.semibold },
  hint: { ...text.caption },
  trailing: {
    ...text.rowPrimary,
    ...text.numeric,
    fontWeight: text.rowPrimary.fontWeight,
  },
});
