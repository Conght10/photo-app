import type { ReactNode } from 'react';
import { StyleSheet, Text } from 'react-native';
import { color, fontSize, spacing } from './tokens';

export function Title({ children }: { children: ReactNode }) {
  return (
    <Text accessibilityRole="header" style={styles.title}>
      {children}
    </Text>
  );
}

export function SectionHeader({ children }: { children: ReactNode }) {
  return (
    <Text accessibilityRole="header" style={styles.section}>
      {children}
    </Text>
  );
}

export function Body({ children, muted = false }: { children: ReactNode; muted?: boolean }) {
  return <Text style={[styles.body, muted && styles.muted]}>{children}</Text>;
}

export function Strong({ children }: { children: ReactNode }) {
  return <Text style={styles.strong}>{children}</Text>;
}

export function ErrorText({ children }: { children: ReactNode }) {
  return (
    <Text style={styles.error} accessibilityLiveRegion="polite">
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  error: { fontSize: fontSize.sm, color: color.danger },
  title: { fontSize: fontSize.xl, fontWeight: '700', color: color.neutral[900] },
  section: {
    marginTop: spacing[2],
    fontSize: fontSize.sm,
    fontWeight: '700',
    color: color.neutral[600],
    textTransform: 'uppercase',
  },
  body: { fontSize: fontSize.base, color: color.neutral[800] },
  muted: { color: color.neutral[600], fontSize: fontSize.sm },
  strong: { fontSize: fontSize.base, fontWeight: '700', color: color.neutral[900] },
});
