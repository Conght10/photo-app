import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { color, spacing } from './tokens';

type Props = {
  children: ReactNode;
  /** Nút chính cố định ở đáy, dễ bấm bằng ngón cái (docs/05 §1.1). */
  footer?: ReactNode;
  scroll?: boolean;
  /** Màn không có header điều hướng → tự chừa tai thỏ/thanh trạng thái. */
  safeTop?: boolean;
};

export function Screen({ children, footer, scroll = true, safeTop = false }: Props) {
  const body = scroll ? (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  ) : (
    <View style={[styles.content, styles.fill]}>{children}</View>
  );
  return (
    <SafeAreaView
      style={styles.root}
      edges={safeTop ? ['top', 'bottom', 'left', 'right'] : ['bottom', 'left', 'right']}
    >
      {body}
      {footer ? <View style={styles.footer}>{footer}</View> : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.neutral[50] },
  fill: { flex: 1 },
  content: { padding: spacing[4], gap: spacing[3], paddingBottom: spacing[8] },
  footer: {
    padding: spacing[4],
    gap: spacing[2],
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: color.neutral[200],
    backgroundColor: color.white,
  },
});
