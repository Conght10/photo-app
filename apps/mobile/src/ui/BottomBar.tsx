import { createContext, useContext, useEffect, type ReactNode } from 'react';
import { StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { backdrop, color, spacing, text } from './tokens';

/** Màu đáy của nền app (đặc) và dạng trong suốt của nó — để gradient không bị viền xám. */
const FADE_SOLID = backdrop.app.base[1];
const FADE_CLEAR = 'rgba(245,240,234,0)';

/** Chỗ chừa dưới nội dung cho thanh một nút (nút 56 + lề đáy 24 + vùng mờ dần phía trên). */
export const BOTTOM_BAR_CLEARANCE = 120;
/** Thanh có dòng tóm tắt phía trên nút. */
export const BOTTOM_BAR_SUMMARY_CLEARANCE = 160;

/** `Screen` cung cấp: BottomBar báo chiều cao thật để nội dung cuộn luôn chừa đủ chỗ (không phụ thuộc hằng số). */
export const BottomBarMeasureContext = createContext<((height: number) => void) | null>(null);

/**
 * Thanh CTA ở chân màn (ADR-019): MỘT nút chính (`<Button size="lg" />`) nổi một mình, không viền/khung;
 * phía sau là dải mờ dần từ trong suốt sang màu nền app để nội dung cuộn không đâm vào nút.
 * Có `summary` → dòng tóm tắt nằm trên nút, ngay trên dải mờ. Chỉ tab bar mới là kính.
 * Truyền vào `<Screen bottomBar={...} bottomBarClearance={BOTTOM_BAR_SUMMARY_CLEARANCE}>` để nội dung không bị che.
 */
export function BottomBar({
  children,
  summary,
  muted = false,
}: {
  children: ReactNode;
  summary?: string;
  /** Tóm tắt chưa đủ thông tin → chữ mờ. */
  muted?: boolean;
}) {
  // Context (không phải hook) để không vỡ khi chưa có SafeAreaProvider (test).
  const bottomInset = useContext(SafeAreaInsetsContext)?.bottom ?? 0;
  const report = useContext(BottomBarMeasureContext);
  useEffect(() => () => report?.(0), [report]);
  const onLayout = (e: LayoutChangeEvent) => report?.(Math.ceil(e.nativeEvent.layout.height));
  return (
    <View
      onLayout={onLayout}
      style={[styles.wrap, { paddingBottom: Math.max(bottomInset, spacing[2]) + spacing[4] }]}
      pointerEvents="box-none"
    >
      <LinearGradient
        colors={[FADE_CLEAR, FADE_SOLID, FADE_SOLID]}
        locations={[0, 0.4, 1]}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      {summary ? (
        <Text style={[styles.summary, muted && styles.muted]} numberOfLines={2}>
          {summary}
        </Text>
      ) : null}
      <View style={styles.actions} pointerEvents="box-none">
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: 44,
    paddingHorizontal: spacing[4],
    gap: 10,
  },
  actions: { gap: 10 },
  summary: {
    ...text.secondary,
    ...text.numeric,
    fontWeight: text.secondary.fontWeight,
    textAlign: 'center',
    color: color.summaryText,
    paddingHorizontal: spacing[2],
  },
  muted: { ...text.bodyMuted, textAlign: 'center' },
});
