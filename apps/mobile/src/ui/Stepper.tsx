import { Pressable, StyleSheet, Text, View } from 'react-native';
import { MinusIcon, PlusIcon } from './icons';
import { color, minTouch, radius, spacing, text } from './tokens';

type Props = {
  /** Nhãn của trường ("Số ảnh đã chỉnh"). */
  label: string;
  /** `null` = chưa ghi (DB dùng null cho "chưa đặt"; docs/20 §2.39 + docs/25 M13). */
  value: number | null;
  onChange: (value: number | null) => void;
  /** Bước cố định mỗi lần chạm (ảnh ±5, địa điểm ±1, ngày ±1). */
  step: number;
  min: number;
  max: number;
  /** Giá trị khi chạm + từ trạng thái chưa ghi; mặc định `min`. */
  startAt?: number;
  /** Chữ hiện ở giữa khi `value === null` ("Chưa ghi"). */
  emptyText: string;
  decreaseLabel: string;
  increaseLabel: string;
  /** Dạng hiển thị của số (vd. 0 → "Trong ngày"); mặc định là chính con số. */
  formatValue?: (value: number) => string;
  /** Có cả hai: hiện chữ-nút đưa trường về chưa ghi (vì nút − dừng ở `min`, không tự về null). */
  clearLabel?: string;
  hint?: string;
  error?: string | null;
};

/**
 * [−] số [+]: nút tròn 44 nền xám lá, số tabular ở giữa, bước cố định, có min/max (docs/20 §2.39).
 * Chạm min → nút − vô hiệu; chạm max → nút + vô hiệu. Chưa ghi (`null`): − vô hiệu, + nhảy tới `startAt ?? min`.
 */
export function Stepper({
  label,
  value,
  onChange,
  step,
  min,
  max,
  startAt,
  emptyText,
  decreaseLabel,
  increaseLabel,
  formatValue,
  clearLabel,
  hint,
  error,
}: Props) {
  const shown = value === null ? emptyText : formatValue ? formatValue(value) : String(value);
  const canDecrease = value !== null && value > min;
  const canIncrease = value === null || value < max;
  const decrease = () => value !== null && onChange(Math.max(min, value - step));
  const increase = () =>
    onChange(
      value === null ? Math.min(max, Math.max(min, startAt ?? min)) : Math.min(max, value + step),
    );
  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <Text style={styles.label}>{label}</Text>
        <View style={styles.controls}>
          <RoundButton label={decreaseLabel} disabled={!canDecrease} onPress={decrease}>
            <MinusIcon size={20} color={canDecrease ? color.neutral[900] : color.disabledFg} />
          </RoundButton>
          <Text
            accessibilityLabel={`${label}, ${shown}`}
            accessibilityRole="adjustable"
            accessibilityValue={
              value === null ? { text: emptyText } : { min, max, now: value, text: shown }
            }
            accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
            onAccessibilityAction={(e) => {
              if (e.nativeEvent.actionName === 'increment' && canIncrease) increase();
              if (e.nativeEvent.actionName === 'decrement' && canDecrease) decrease();
            }}
            style={[styles.value, value === null && styles.empty]}
          >
            {shown}
          </Text>
          <RoundButton label={increaseLabel} disabled={!canIncrease} onPress={increase}>
            <PlusIcon size={20} color={canIncrease ? color.neutral[900] : color.disabledFg} />
          </RoundButton>
        </View>
      </View>
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      {error ? (
        <Text accessibilityLiveRegion="polite" style={styles.error}>
          {error}
        </Text>
      ) : null}
      {clearLabel && value !== null ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${clearLabel}: ${label}`}
          hitSlop={spacing[2]}
          onPress={() => onChange(null)}
          style={styles.clear}
        >
          <Text style={styles.clearText}>{clearLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function RoundButton({
  label,
  disabled,
  onPress,
  children,
}: {
  label: string;
  disabled: boolean;
  onPress: () => void;
  children: React.ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.round,
        pressed && styles.pressed,
        disabled && styles.roundOff,
      ]}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing[1] },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[3],
  },
  label: { ...text.rowPrimary, flex: 1 },
  controls: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  round: {
    width: minTouch,
    height: minTouch,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    backgroundColor: color.secondary,
  },
  pressed: { backgroundColor: color.divider },
  roundOff: { backgroundColor: color.disabledBg },
  value: {
    ...text.rowPrimary,
    ...text.numeric,
    minWidth: minTouch + spacing[2],
    textAlign: 'center',
  },
  empty: { ...text.secondary },
  hint: text.caption,
  error: { ...text.secondary, color: color.status.danger.fg },
  clear: { alignSelf: 'flex-end', minHeight: spacing[6], justifyContent: 'center' },
  clearText: { ...text.chip, color: color.accent },
});
