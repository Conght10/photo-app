import { Pressable, StyleSheet, Text, View } from 'react-native';
import { color, fontSize, minTouch, radius, spacing, fonts } from './tokens';

export function Checkbox({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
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
      <Text style={styles.label}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: minTouch, flexDirection: 'row', alignItems: 'center', gap: spacing[3] },
  box: {
    width: 24,
    height: 24,
    borderRadius: radius.card / 2,
    borderWidth: 2,
    borderColor: color.neutral[400],
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.white,
  },
  boxOn: { borderColor: color.primary, backgroundColor: color.primary },
  tick: { ...fonts.bold, color: color.white },
  label: { ...fonts.regular, flex: 1, fontSize: fontSize.sm, color: color.neutral[800] },
});
