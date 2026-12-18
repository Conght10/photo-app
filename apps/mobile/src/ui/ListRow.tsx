import { Children, Fragment, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { ChevronRightIcon } from './icons';
import { SectionHeader } from './Text';
import { color, fonts, minTouch, radius, spacing, surface, text } from './tokens';
import { useReduceTransparency } from './useReduceTransparency';

type Props = {
  label: string;
  value?: string;
  onPress?: () => void;
  danger?: boolean;
  /** Giá trị cần chú ý (vd. chưa có tài khoản nhận cọc) — tô màu cảnh báo, không chỉ dựa vào màu: chữ đã nói rõ. */
  warn?: boolean;
  leading?: ReactNode;
  /** Chip/giá trị bên phải (trước mũi tên). */
  trailing?: ReactNode;
  /** Hàng công tắc bật/tắt: truyền cả `switchValue` và `onSwitchChange` (hàng không điều hướng, không chevron). */
  switchValue?: boolean;
  onSwitchChange?: (value: boolean) => void;
  /** Vô hiệu: mờ, không bấm được. */
  disabled?: boolean;
  /** Đang tải: spinner thay cho mũi tên/công tắc, không bấm được. */
  loading?: boolean;
  /** Nhãn đọc cho trình đọc màn hình khi khác nhãn hiển thị (vd. thêm trạng thái đạt/chưa đạt). */
  accessibilityLabel?: string;
};

/** Hàng danh sách: đặt trong `ListGroup` (một thẻ, ngăn bằng divider). */
export function ListRow({
  label,
  value,
  onPress,
  danger = false,
  warn = false,
  leading,
  trailing,
  switchValue,
  onSwitchChange,
  disabled = false,
  loading = false,
  accessibilityLabel,
}: Props) {
  const isSwitch = switchValue !== undefined && onSwitchChange !== undefined;
  const inactive = disabled || loading;
  const pressable = onPress !== undefined && !isSwitch && !inactive;
  return (
    <Pressable
      {...(accessibilityLabel ? { accessibilityLabel } : {})}
      accessibilityRole={isSwitch ? 'switch' : onPress ? 'button' : 'text'}
      accessibilityState={{
        disabled: inactive,
        busy: loading,
        ...(isSwitch ? { checked: switchValue } : {}),
      }}
      disabled={isSwitch ? inactive : !pressable}
      onPress={isSwitch && !inactive ? () => onSwitchChange(!switchValue) : onPress}
      style={({ pressed }) => [
        styles.row,
        pressed && pressable && styles.pressed,
        inactive && styles.inactive,
      ]}
    >
      {leading}
      <View style={styles.texts}>
        <Text style={[styles.label, danger && styles.danger]}>{label}</Text>
        {value ? <Text style={[styles.value, warn && styles.warn]}>{value}</Text> : null}
      </View>
      {trailing}
      {loading ? (
        <ActivityIndicator color={color.neutral[600]} />
      ) : isSwitch ? (
        <Switch
          value={switchValue}
          disabled={disabled}
          onValueChange={onSwitchChange}
          trackColor={{ false: color.divider, true: color.ink }}
          thumbColor={color.white}
          accessibilityLabel={label}
        />
      ) : onPress && !danger ? (
        <ChevronRightIcon size={16} color={disabled ? color.disabledFg : color.neutral[600]} />
      ) : null}
    </Pressable>
  );
}

/** Nhóm hàng trong MỘT thẻ trắng trong mờ, có nhãn nhóm phía trên (docs/19 §4). */
export function ListGroup({
  title,
  children,
  plain = false,
}: {
  title?: string;
  children: ReactNode;
  /** Không vẽ thẻ (khi đã nằm trong một `Card`). */
  plain?: boolean;
}) {
  const solid = useReduceTransparency();
  const items = Children.toArray(children);
  return (
    <View style={styles.group}>
      {title ? <SectionHeader>{title}</SectionHeader> : null}
      <View style={[plain ? null : solid ? surface.cardSolid : surface.card, styles.box]}>
        {items.map((child, i) => (
          <Fragment key={i}>
            {i > 0 ? <View style={styles.separator} /> : null}
            {child}
          </Fragment>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: spacing[2] },
  box: { overflow: 'hidden', borderRadius: radius.card },
  separator: { height: 1, marginHorizontal: spacing[3], backgroundColor: color.divider },
  row: {
    minHeight: minTouch + 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[2],
    borderRadius: radius.inner,
  },
  pressed: { backgroundColor: color.secondary },
  inactive: { opacity: 0.5 },
  texts: { flex: 1, gap: 2 },
  label: { ...text.rowPrimary },
  danger: { ...fonts.semibold, color: color.status.danger.fg },
  value: { ...text.secondary },
  warn: { ...fonts.semibold, color: color.status.warning.fg },
});
