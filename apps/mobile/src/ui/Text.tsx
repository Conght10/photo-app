import type { ReactNode } from 'react';
import { StyleSheet, Text } from 'react-native';
import { color, text } from './tokens';

/** Tiêu đề trong nội dung (không phải header màn hình — dùng `Screen title`). */
export function Title({ children }: { children: ReactNode }) {
  return (
    <Text accessibilityRole="header" style={text.titlePushed}>
      {children}
    </Text>
  );
}

/** Nhãn nhóm: 12 / 700 / HOA / muted. */
export function SectionHeader({ children }: { children: ReactNode }) {
  return (
    <Text accessibilityRole="header" style={text.sectionLabel}>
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
  error: { ...text.secondary, color: color.status.danger.fg },
  body: { ...text.body },
  muted: { ...text.secondary },
  strong: { ...text.rowPrimary },
});
