import { BlurView } from 'expo-blur';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import type { ReactNode } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { resolveGlassMode } from './glass-mode';
import { color, radius as radii } from './tokens';
import { useReduceTransparency } from './useReduceTransparency';

type Props = {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  radius?: number;
  /** Kính dạng tương tác (iOS 26 phản hồi khi chạm) — cho nút nổi. */
  interactive?: boolean;
};

/**
 * Lớp kính dùng cho điều hướng nổi (tab bar, nút +, header, nền sheet) — ADR-016.
 * KHÔNG dùng cho thẻ nội dung, form hay số tiền: những chỗ đó giữ nền trắng đặc.
 */
export function GlassSurface({
  children,
  style,
  radius = radii.glass,
  interactive = false,
}: Props) {
  const reduceTransparency = useReduceTransparency();
  const mode = resolveGlassMode({
    os: Platform.OS,
    liquidGlassAvailable: Platform.OS === 'ios' && isLiquidGlassAvailable(),
    reduceTransparency,
  });
  const shape = [styles.base, { borderRadius: radius }, style];

  if (mode === 'liquid') {
    return (
      <GlassView glassEffectStyle="regular" isInteractive={interactive} style={shape}>
        {children}
      </GlassView>
    );
  }
  if (mode === 'blur') {
    return (
      <BlurView intensity={60} tint="light" style={[shape, styles.blurEdge]}>
        <View style={[StyleSheet.absoluteFill, styles.blurTint]} pointerEvents="none" />
        {children}
      </BlurView>
    );
  }
  return <View style={[shape, mode === 'tint' ? styles.tint : styles.solid]}>{children}</View>;
}

const styles = StyleSheet.create({
  base: { overflow: 'hidden' },
  blurEdge: { borderWidth: StyleSheet.hairlineWidth, borderColor: color.glass.border },
  blurTint: { backgroundColor: color.glass.tint },
  tint: {
    backgroundColor: color.glass.tintStrong,
    borderWidth: 1,
    borderColor: color.glass.edge,
  },
  solid: { backgroundColor: color.surface, borderWidth: 1, borderColor: color.neutral[200] },
});
