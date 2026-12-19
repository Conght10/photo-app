import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { layout, spacing, surface } from './tokens';
import { useReduceTransparency } from './useReduceTransparency';

type Props = {
  children: ReactNode;
  /** `claimed` = thẻ tiền E1 (khách báo đã chuyển): nền ấm + viền hổ phách. Mỗi màn chỉ một thẻ E1 nổi. */
  variant?: 'default' | 'claimed';
  style?: StyleProp<ViewStyle>;
};

/** Thẻ trắng trong mờ, bo 24, bóng nhẹ, KHÔNG blur. Bật "Giảm độ trong suốt" → trắng đặc. */
export function Card({ children, variant = 'default', style }: Props) {
  const solid = useReduceTransparency();
  const base =
    variant === 'claimed' ? surface.claimedCard : solid ? surface.cardSolid : surface.card;
  return <View style={[base, styles.pad, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  pad: { gap: spacing[3], padding: layout.cardPadding },
});
