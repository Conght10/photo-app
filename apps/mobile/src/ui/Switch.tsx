import { Pressable, StyleSheet, Switch as NativeSwitch, Text, View } from 'react-native';
import { color, minTouch, spacing, text } from './tokens';

/**
 * Công tắc hệ điều hành, màu bật = ink (docs/20 §2.39). Luôn đi kèm nhãn + câu nói hậu quả (`description`),
 * vd. "Đang nhận đặt" / "Khách thấy gói này trên trang của bạn". Cả hàng chạm được (≥ 44).
 */
export function Switch({
  label,
  description,
  value,
  onValueChange,
  disabled = false,
}: {
  label: string;
  description?: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityHint={description}
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      onPress={() => onValueChange(!value)}
      style={[styles.row, disabled && styles.disabled]}
    >
      <View style={styles.texts}>
        <Text style={text.rowPrimary}>{label}</Text>
        {description ? <Text style={text.secondary}>{description}</Text> : null}
      </View>
      <NativeSwitch
        value={value}
        disabled={disabled}
        onValueChange={onValueChange}
        trackColor={{ false: color.divider, true: color.ink }}
        thumbColor={color.white}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: minTouch,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[3],
  },
  texts: { flex: 1, gap: spacing[1] },
  disabled: { opacity: 0.5 },
});
