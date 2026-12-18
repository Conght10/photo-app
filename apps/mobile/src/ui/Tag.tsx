import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { color, radius, spacing, text } from './tokens';

/**
 * Nhãn thông tin trung tính (docs/20 §2.43): pill xám lá, chữ chính. Cho thông tin KHÔNG phải trạng thái
 * (nguồn lịch, thể loại, "Chưa ghi gói gồm gì"). Không tô màu trạng thái. `icon` (tuỳ chọn) cỡ 14, màu chữ chính.
 */
export function Tag({ label, icon }: { label: string; icon?: ReactNode }) {
  return (
    <View accessible accessibilityLabel={label} style={styles.tag}>
      {icon}
      <Text style={styles.text}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tag: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[1],
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[1],
    borderRadius: radius.pill,
    backgroundColor: color.secondary,
  },
  text: { ...text.chip, color: color.neutral[900] },
});
