// Dấu chữ S + tên app (dùng ở M1 và K0).
import { StyleSheet, Text, View } from 'react-native';
import { color, radius, spacing, text } from '@/ui/tokens';

export function Brand({ name }: { name: string }) {
  return (
    <View style={styles.brand}>
      <View style={styles.mark} aria-hidden>
        <Text style={styles.markText}>S</Text>
      </View>
      <Text style={styles.brandName}>{name}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  brand: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  mark: {
    width: 32,
    height: 32,
    borderRadius: radius.inner,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.ink,
  },
  markText: { ...text.cardTitle, color: color.white },
  brandName: { ...text.cardTitle },
});
