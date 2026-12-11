import { LinearGradient } from 'expo-linear-gradient';
import { useState, type ReactNode } from 'react';
import { Platform, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';
import { TAB_BAR_CLEARANCE, color, spacing } from './tokens';

type Props = {
  children: ReactNode;
  /** Nút chính cố định ở đáy, dễ bấm bằng ngón cái (docs/05 §1.1). */
  footer?: ReactNode;
  scroll?: boolean;
  /** Màn trong tab: không có header điều hướng → tự chừa vùng trên và chừa chỗ cho tab bar nổi. */
  inTabs?: boolean;
  /** Gradient pastel rất nhạt phía sau (màn tổng quan) để lớp kính có màu khúc xạ — ADR-016. */
  backdrop?: boolean;
  /** Kéo xuống để tải lại (chỉ khi `scroll`). */
  onRefresh?: () => Promise<unknown> | undefined;
};

export function Screen({
  children,
  footer,
  scroll = true,
  inTabs = false,
  backdrop = false,
  onRefresh,
}: Props) {
  const [refreshing, setRefreshing] = useState(false);
  const pull = onRefresh
    ? () => {
        setRefreshing(true);
        void Promise.resolve(onRefresh()).finally(() => setRefreshing(false));
      }
    : undefined;
  const edges: Edge[] = inTabs ? ['top', 'left', 'right'] : ['bottom', 'left', 'right'];
  const contentStyle = [styles.content, inTabs && { paddingBottom: TAB_BAR_CLEARANCE }];
  const body = scroll ? (
    <ScrollView
      contentContainerStyle={contentStyle}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        pull ? (
          <RefreshControl refreshing={refreshing} onRefresh={pull} tintColor={color.neutral[600]} />
        ) : undefined
      }
      // iOS: header kính trong suốt → nội dung tự lùi xuống dưới header khi chưa cuộn.
      contentInsetAdjustmentBehavior={Platform.OS === 'ios' ? 'automatic' : 'never'}
    >
      {children}
    </ScrollView>
  ) : (
    <View style={[contentStyle, styles.fill]}>{children}</View>
  );
  return (
    <SafeAreaView style={[styles.root, backdrop && styles.clear]} edges={edges}>
      {backdrop ? (
        <LinearGradient
          colors={color.backdrop}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        />
      ) : null}
      {body}
      {footer ? <View style={styles.footer}>{footer}</View> : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.neutral[50] },
  clear: { backgroundColor: color.surface },
  fill: { flex: 1 },
  content: { padding: spacing[4], gap: spacing[3], paddingBottom: spacing[8] },
  footer: {
    padding: spacing[4],
    gap: spacing[2],
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: color.neutral[200],
    backgroundColor: color.surface,
  },
});
