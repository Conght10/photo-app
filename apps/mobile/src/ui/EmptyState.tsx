import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { InboxIcon } from './icons';
import { color, spacing, text as textStyle } from './tokens';

/**
 * Trạng thái trống (docs/20 §3.4): icon + MỘT câu nói vì sao trống + (tuỳ chọn) MỘT hành động.
 * `icon` mặc định InboxIcon 24; truyền `null` để bỏ icon.
 */
export function EmptyState({
  text,
  action,
  icon,
}: {
  text: string;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <View style={styles.center}>
      {icon === null ? null : (icon ?? <InboxIcon size={32} color={color.neutral[600]} />)}
      <Text style={styles.text}>{text}</Text>
      {action}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', gap: spacing[3], paddingVertical: spacing[8], paddingHorizontal: spacing[4] },
  text: { ...textStyle.secondary, textAlign: 'center' },
});
