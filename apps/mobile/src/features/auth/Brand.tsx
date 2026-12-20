// Dấu logo + tên app (dùng ở M1 và K0) — docs/20 §1.9.
import { StyleSheet, Text, View } from 'react-native';
import { LogoMark } from '@/ui/LogoMark';
import { spacing, text } from '@/ui/tokens';

export function Brand({ name }: { name: string }) {
  return (
    <View style={styles.brand}>
      <View aria-hidden>
        <LogoMark size={32} />
      </View>
      <Text style={styles.brandName}>{name}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  brand: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  brandName: { ...text.cardTitle },
});
