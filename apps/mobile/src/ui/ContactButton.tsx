import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { color, minTouch, radius, spacing, text } from './tokens';

type Props = {
  label: string;
  accessibilityLabel: string;
  icon: (p: { size: number; color: string }) => ReactNode;
  onPress: () => void;
};

/** Pill phụ cho hàng liên hệ (Gọi / Zalo / Chỉ đường): icon nét + nhãn một dòng, co theo nội dung rồi giãn đều. */
export function ContactButton({ label, accessibilityLabel, icon, onPress }: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => [styles.base, pressed && styles.pressed]}
    >
      <View importantForAccessibility="no-hide-descendants">
        {icon({ size: 16, color: color.neutral[900] })}
      </View>
      <Text style={styles.label} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Hàng chứa các ContactButton: tự xuống dòng khi cỡ chữ lớn thay vì bóp nhãn. */
export const contactRowStyle = {
  flexDirection: 'row' as const,
  flexWrap: 'wrap' as const,
  gap: spacing[2],
};

const styles = StyleSheet.create({
  base: {
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: minTouch,
    paddingHorizontal: 10,
    borderRadius: radius.pill,
    backgroundColor: color.secondary,
  },
  pressed: { backgroundColor: color.divider },
  label: { ...text.buttonMd, color: color.neutral[900] },
});
