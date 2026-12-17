import { useContext, useState, type ReactNode } from 'react';
import { Platform, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, SafeAreaInsetsContext, type Edge } from 'react-native-safe-area-context';
import { Backdrop } from './Backdrop';
import { BOTTOM_BAR_CLEARANCE, BottomBarMeasureContext } from './BottomBar';
import { ScreenTopBar } from './ScreenTopBar';
import { tabContentClearance } from './GlassTabBar';
import { color, layout, spacing, text } from './tokens';

type Props = {
  children: ReactNode;
  /** Thanh kính nổi ở đáy (dùng `BottomBar`) — Screen tự chừa chỗ để nội dung không bị che. */
  bottomBar?: ReactNode;
  /** Chỗ cho `bottomBar` cao hơn mặc định (vd. có dòng tóm tắt). */
  bottomBarClearance?: number;
  /** Footer dạng cũ (nút xếp dọc, nền trong suốt, không viền). Màn mới nên dùng `bottomBar`. */
  footer?: ReactNode;
  scroll?: boolean;
  /** Màn gốc của tab: tiêu đề 30/36 (titleTab) và chừa chỗ cho tab bar nổi. Màn khác dùng titlePushed 26/32. */
  inTabs?: boolean;
  /** Không còn tác dụng: Screen luôn chừa vùng status bar/tai thỏ phía trên. Giữ để code cũ vẫn biên dịch. */
  safeTop?: boolean;
  /** Không còn tác dụng: mọi màn đều có nền gradient (ADR-019). Giữ để code cũ vẫn biên dịch. */
  backdrop?: boolean;
  /** Thanh trên cùng tự vẽ: `true` = nút quay lại icon (mặc định `router.back`), hàm = hành vi riêng. Thay header gốc (docs/19 §4). */
  back?: boolean | (() => void);
  /** Nhãn đọc màn hình của nút quay lại (mặc định "Quay lại"). */
  backLabel?: string;
  /** Hành động chữ nhỏ ở góc phải thanh trên cùng (`TopBarAction`). */
  topRight?: ReactNode;
  /** Mẫu header: eyebrow → tiêu đề lớn → phụ đề mờ. */
  eyebrow?: string;
  title?: string;
  /** Không còn tác dụng: cỡ tiêu đề suy ra từ `inTabs` (30/36) hoặc không (26/32). Giữ để code cũ vẫn biên dịch. */
  titleLong?: boolean;
  subtitle?: string;
  /** Góc phải của header (vd. avatar). */
  headerRight?: ReactNode;
  /** Chèn ngay dưới tiêu đề nhưng trong header (vd. StatusChip). */
  headerExtra?: ReactNode;
  /** Kéo xuống để tải lại (chỉ khi `scroll`). */
  onRefresh?: () => Promise<unknown> | undefined;
};

export function Screen({
  children,
  bottomBar,
  bottomBarClearance = BOTTOM_BAR_CLEARANCE,
  footer,
  scroll = true,
  inTabs = false,
  back,
  backLabel,
  topRight,
  eyebrow,
  title,
  subtitle,
  headerRight,
  headerExtra,
  onRefresh,
}: Props) {
  const [refreshing, setRefreshing] = useState(false);
  const pull = onRefresh
    ? () => {
        setRefreshing(true);
        void Promise.resolve(onRefresh()).finally(() => setRefreshing(false));
      }
    : undefined;
  const insetBottom = useContext(SafeAreaInsetsContext)?.bottom ?? 0;
  const [barHeight, setBarHeight] = useState(0);
  const hasTopBar = Boolean(back || topRight);
  // Header gốc của Stack đã tắt (app/_layout.tsx) → Screen luôn tự chừa status bar/tai thỏ, có thanh trên hay không.
  // Tab: đáy do tab bar nổi + tabContentClearance (GlassTabBar) lo, không chừa vùng an toàn dưới.
  const edges: Edge[] = inTabs ? ['top', 'left', 'right'] : ['top', 'bottom', 'left', 'right'];
  const bottomPad = inTabs
    ? tabContentClearance(insetBottom)
    : bottomBar
      ? barHeight > 0
        ? barHeight + spacing[3]
        : bottomBarClearance
      : spacing[8];
  const hasHeader = Boolean(eyebrow || title || subtitle);
  const contentStyle = [
    styles.content,
    { paddingBottom: bottomPad },
    !hasTopBar && { paddingTop: spacing[8] },
    hasTopBar && { paddingTop: spacing[2] },
  ];
  const header = hasHeader ? (
    <View style={styles.header}>
      <View style={styles.headerRow}>
        <View style={styles.headerTexts}>
          {eyebrow ? <Text style={text.eyebrow}>{eyebrow}</Text> : null}
          {title ? (
            <Text accessibilityRole="header" style={inTabs ? text.titleTab : text.titlePushed}>
              {title}
            </Text>
          ) : null}
        </View>
        {headerRight}
      </View>
      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      {headerExtra}
    </View>
  ) : null;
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
      {header}
      {children}
    </ScrollView>
  ) : (
    <View style={[contentStyle, styles.fill]}>
      {header}
      {children}
    </View>
  );
  return (
    <SafeAreaView style={styles.root} edges={edges}>
      <Backdrop />
      {hasTopBar ? <ScreenTopBar back={back ?? false} {...(backLabel ? { backLabel } : {})} right={topRight} /> : null}
      {body}
      {footer ? <View style={styles.footer}>{footer}</View> : null}
      <BottomBarMeasureContext.Provider value={setBarHeight}>{bottomBar}</BottomBarMeasureContext.Provider>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.backdrop[0] },
  fill: { flex: 1 },
  content: {
    paddingHorizontal: layout.screenPaddingX,
    paddingTop: spacing[4],
    gap: layout.groupGap,
  },
  header: { gap: spacing[2] },
  headerRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing[3] },
  headerTexts: { flex: 1, gap: 6 },
  subtitle: { ...text.body, color: color.neutral[600] },
  footer: {
    paddingHorizontal: layout.screenPaddingX,
    paddingVertical: spacing[3],
    gap: spacing[2],
  },
});
