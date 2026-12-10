import { Pressable, StyleSheet, Text, View } from 'react-native';
import { color, fontSize, minTouch, spacing, fonts } from './tokens';

type Props = {
  label: string;
  value?: string;
  onPress?: () => void;
  danger?: boolean;
};

export function ListRow({ label, value, onPress, danger = false }: Props) {
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : 'text'}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View style={styles.texts}>
        <Text style={[styles.label, danger && styles.danger]}>{label}</Text>
        {value ? <Text style={styles.value}>{value}</Text> : null}
      </View>
      {onPress ? <Text style={styles.chevron}>›</Text> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: minTouch + 8,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[2],
    backgroundColor: color.white,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: color.neutral[200],
  },
  pressed: { backgroundColor: color.neutral[50] },
  texts: { flex: 1, gap: 2 },
  label: { ...fonts.regular, fontSize: fontSize.base, color: color.neutral[900] },
  danger: { ...fonts.semibold, color: color.danger },
  value: { ...fonts.regular, fontSize: fontSize.sm, color: color.neutral[600] },
  chevron: { ...fonts.regular, fontSize: fontSize.lg, color: color.neutral[400] },
});
