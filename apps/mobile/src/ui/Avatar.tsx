import { StyleSheet, Text, View } from 'react-native';
import { color, fonts } from './tokens';

/** "Trần Bảo" → "TB": chữ đầu của hai từ cuối (tên gọi thường ở cuối với tên Việt). */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const picked = words.length >= 2 ? words.slice(-2) : words;
  return picked.map((w) => w.charAt(0).toUpperCase()).join('');
}

/** `tone="warm"` cho thẻ E1 (nền hổ phách nhạt). Mặc định: ink nhạt. */
export function Avatar({
  name,
  size = 40,
  tone = 'ink',
}: {
  name: string;
  size?: number;
  tone?: 'ink' | 'warm';
}) {
  const bg = tone === 'warm' ? color.warm.avatarBg : color.inkTint;
  const fg = tone === 'warm' ? color.warm.avatarFg : color.accent;
  return (
    <View
      aria-hidden
      style={[
        styles.circle,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: bg },
      ]}
    >
      <Text style={[styles.text, { fontSize: size * 0.34, color: fg }]}>{initialsOf(name)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  circle: { alignItems: 'center', justifyContent: 'center' },
  text: { ...fonts.bold },
});
