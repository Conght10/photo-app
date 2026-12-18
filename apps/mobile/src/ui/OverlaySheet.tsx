import type { ReactNode } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import { backdrop, spacing } from './tokens';

export function OverlaySheet({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[styles.sheet, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  sheet: {
    marginTop: -28,
    paddingTop: 28,
    paddingHorizontal: 24,
    paddingBottom: spacing[5],
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    backgroundColor: backdrop.cream.solid,
    gap: spacing[5],
  },
});
