import { Pressable, StyleSheet, Text, View } from 'react-native';
import { PhotoImage, type PhotoSource } from './PhotoImage';
import { color, radius, spacing, text } from './tokens';

type Props = {
  label: string;
  photo: PhotoSource;
  selected?: boolean;
  onPress?: () => void;
};

/**
 * Ô thể loại có ảnh (docs/20 §2.28): ảnh vuông bo 16, nhãn dưới ảnh (1 dòng), không chữ trên ảnh.
 * Chọn = viền accent 2px quanh ảnh + nhãn accent. Ô lấp đầy chiều ngang của cột chứa nó (4 cột/hàng, khe 12 do nơi gọi).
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
        <PhotoImage source={photo} style={styles.photo} />
      </View>
      <Text numberOfLines={1} style={[text.chip, selected && styles.labelSelected]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: { gap: spacing[2], alignItems: 'center' },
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
  labelSelected: { color: color.accent },
});
