import { Pressable, StyleSheet, Text, View } from 'react-native';
import { color, radius, spacing, surface, text } from './tokens';
import { useReduceTransparency } from './useReduceTransparency';

type TileProps = {
  /** "Khu vực". */
  label: string;
  /** "Hà Nội" / "Mọi mức giá". */
  value: string;
  /** Đang lọc → giá trị màu accent. */
  active?: boolean;
  onPress?: () => void;
};

/** Một ô lọc (docs/20 §2.29): nhãn `caption` trên, giá trị `rowPrimary` 1 dòng dưới, cao ≥ 64. Bấm → Sheet chọn. */
export function FilterTile({ label, value, active = false, onPress }: TileProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value}`}
      onPress={onPress}
      style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
    >
      <Text style={text.caption} numberOfLines={1}>
        {label}
      </Text>
      <Text
        style={[text.rowPrimary, active && styles.active]}
        numberOfLines={1}
        ellipsizeMode="tail"
      >
        {value}
      </Text>
    </Pressable>
  );
}

/** Nhóm ô lọc chia đều trong một thẻ, ngăn bằng đường kẻ dọc. */
export function FilterTileGroup({ items }: { items: readonly (TileProps & { key: string })[] }) {
  const solid = useReduceTransparency();
  return (
    <View style={[solid ? surface.cardSolid : surface.card, styles.card]}>
      {items.map(({ key, ...tile }, i) => (
        <View key={key} style={[styles.cell, i > 0 && styles.divider]}>
          <FilterTile {...tile} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', overflow: 'hidden', borderRadius: radius.card },
  cell: { flex: 1 },
  divider: { borderLeftWidth: 1, borderLeftColor: color.divider },
  tile: {
    minHeight: 64,
    justifyContent: 'center',
    gap: spacing[1],
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[2],
  },
  pressed: { backgroundColor: color.secondary },
  active: { color: color.accent },
});
