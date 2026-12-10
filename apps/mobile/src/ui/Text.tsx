import type { ReactNode } from 'react';
import { StyleSheet, Text } from 'react-native';
import { color, fontSize, spacing, fonts } from './tokens';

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
  error: { ...fonts.regular, fontSize: fontSize.sm, color: color.dangerFg },
  title: { ...fonts.display, fontSize: 28, lineHeight: 36, color: color.neutral[900] },
  section: {
    ...fonts.bold,
    marginTop: spacing[2],
    fontSize: fontSize.sm,
    color: color.neutral[600],
    textTransform: 'uppercase',
  },
  body: { ...fonts.regular, fontSize: fontSize.base, color: color.neutral[800] },
  muted: { ...fonts.regular, color: color.neutral[600], fontSize: fontSize.sm },
  strong: { ...fonts.bold, fontSize: fontSize.base, color: color.neutral[900] },
});
