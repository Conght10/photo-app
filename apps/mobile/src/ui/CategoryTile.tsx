import { Pressable, StyleSheet, Text, View } from 'react-native';
import { PhotoImage, type PhotoSource } from './PhotoImage';
import { color, radius, spacing, text } from './tokens';

type Props = {
  label: string;
  /** `null` = thể loại chưa có ảnh → ô nền `secondary` (xám lá), không ảnh. */
  photo: PhotoSource | null;
  selected?: boolean;
  onPress?: () => void;
};

/**
 * Ô thể loại có ảnh (docs/20 §2.28): ảnh vuông bo 16, nhãn dưới ảnh (1 dòng), không chữ trên ảnh.
 * Chọn = viền accent 2px quanh ảnh + nhãn accent. Ô rộng cố định `TILE_WIDTH` (4 ô/hàng trên máy 390, khe 12 do nơi gọi),
 * nên đặt được cả trong hàng cuộn ngang.
 */
export function CategoryTile({ label, photo, selected = false, onPress }: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
    >
      <View style={[styles.frame, selected && styles.frameSelected]}>
        {photo ? <PhotoImage source={photo} style={styles.photo} /> : <View style={styles.empty} />}
      </View>
      <Text numberOfLines={1} style={[text.chip, selected && styles.labelSelected]}>
        {label}
      </Text>
    </Pressable>
  );
}

export const TILE_WIDTH = 80;

const styles = StyleSheet.create({
  tile: { width: TILE_WIDTH, gap: spacing[2], alignItems: 'center' },
  pressed: { opacity: 0.7 },
  frame: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: radius.inner,
    borderWidth: 2,
    borderColor: 'transparent',
    overflow: 'hidden',
  },
  frameSelected: { borderColor: color.accent },
  photo: { flex: 1 },
  empty: { flex: 1, backgroundColor: color.secondary },
  labelSelected: { color: color.accent },
});
