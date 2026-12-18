import { useState } from 'react';
import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { color } from './tokens';

/** Nguồn ảnh chung cho component phía khách. `blurhash` để dành cho lớp tải ảnh sau này (chưa có thư viện vẽ). */
export type PhotoSource = { uri: string; blurhash?: string; width?: number; height?: number };

/** Ô ảnh: nền `photoPlaceholder` khi chưa tải xong hoặc ảnh lỗi (docs/20 §1.1). Ảnh trang trí → ẩn khỏi trình đọc màn hình. */
export function PhotoImage({
  source,
  style,
  accessibilityLabel,
}: {
  source: PhotoSource;
  style?: StyleProp<ViewStyle>;
  /** Có nhãn thì ảnh được đọc; không có = ảnh trang trí. */
  accessibilityLabel?: string;
}) {
  const [failed, setFailed] = useState(false);
  return (
    <View
      style={[styles.box, style]}
      {...(accessibilityLabel
        ? { accessible: true, accessibilityRole: 'image' as const, accessibilityLabel }
        : {
            accessibilityElementsHidden: true,
            importantForAccessibility: 'no-hide-descendants' as const,
          })}
    >
      {failed ? null : (
        <Image
          source={{ uri: source.uri }}
          resizeMode="cover"
          onError={() => setFailed(true)}
          style={StyleSheet.absoluteFill}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { backgroundColor: color.photoPlaceholder, overflow: 'hidden' },
});
