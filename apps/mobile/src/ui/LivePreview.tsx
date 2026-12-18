import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { commonStrings } from './strings';
import { SectionHeader } from './Text';
import { color, radius, spacing } from './tokens';

/**
 * "KHÁCH SẼ THẤY" (docs/20 §2.40): thẻ viền đứt chứa ĐÚNG component phía khách (PackageCard, PhotographerCard)
 * với dữ liệu đang nhập. Chỉ để xem: không nhận chạm.
 */
export function LivePreview({
  children,
  label = commonStrings.livePreviewLabel,
}: {
  children: ReactNode;
  label?: string;
}) {
  return (
    <View accessibilityLabel={label} style={styles.box}>
      <SectionHeader>{label}</SectionHeader>
      <View pointerEvents="none">{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    gap: spacing[2],
    padding: spacing[4],
    borderRadius: radius.card,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: color.dashedBorder,
  },
});
