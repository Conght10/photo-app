import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { color, radius, spacing } from './tokens';

export function Card({ children }: { children: ReactNode }) {
  return <View style={styles.card}>{children}</View>;
}

const styles = StyleSheet.create({
  card: {
    gap: spacing[2],
    padding: spacing[4],
    backgroundColor: color.white,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: color.neutral[100],
  },
});
