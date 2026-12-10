import { StyleSheet, Text, View } from 'react-native';
import { color, fonts } from './tokens';

/** "Trần Bảo" → "TB": chữ đầu của hai từ cuối (tên gọi thường ở cuối với tên Việt). */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const picked = words.length >= 2 ? words.slice(-2) : words;
  return picked.map((w) => w.charAt(0).toUpperCase()).join('');
}

export function Avatar({ name, size = 40 }: { name: string; size?: number }) {
  return (
    <View
      aria-hidden
      style={[styles.circle, { width: size, height: size, borderRadius: size / 2 }]}
    >
      <Text style={[styles.text, { fontSize: size * 0.36 }]}>{initialsOf(name)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  circle: { alignItems: 'center', justifyContent: 'center', backgroundColor: color.neutral[100] },
  text: { ...fonts.semibold, color: color.neutral[800] },
});
