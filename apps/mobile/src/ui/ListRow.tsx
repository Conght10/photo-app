import { Children, Fragment, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SectionHeader } from './Text';
import { color, fontSize, fonts, minTouch, radius, spacing } from './tokens';

type Props = {
  label: string;
  value?: string;
  onPress?: () => void;
  danger?: boolean;
  /** Giá trị cần chú ý (vd. chưa có tài khoản nhận cọc) — tô màu cảnh báo, không chỉ dựa vào màu: chữ đã nói rõ. */
  warn?: boolean;
  leading?: ReactNode;
};

export function ListRow({ label, value, onPress, danger = false, warn = false, leading }: Props) {
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : 'text'}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      {leading}
      <View style={styles.texts}>
        <Text style={[styles.label, danger && styles.danger]}>{label}</Text>
        {value ? <Text style={[styles.value, warn && styles.warn]}>{value}</Text> : null}
      </View>
      {onPress && !danger ? <Text style={styles.chevron}>›</Text> : null}
    </Pressable>
  );
}

/** Nhóm hàng trong khối bo góc có nhãn (inset grouped) — docs/19 §4. */
export function ListGroup({ title, children }: { title?: string; children: ReactNode }) {
  const items = Children.toArray(children);
  return (
    <View style={styles.group}>
      {title ? <SectionHeader>{title}</SectionHeader> : null}
      <View style={styles.box}>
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
  group: { gap: spacing[2], marginTop: spacing[3] },
  box: {
    overflow: 'hidden',
    borderRadius: radius.card,
    backgroundColor: color.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: color.neutral[200],
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    marginLeft: spacing[4],
    backgroundColor: color.neutral[200],
  },
  row: {
    minHeight: minTouch + 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[2],
    backgroundColor: color.surface,
  },
  pressed: { backgroundColor: color.neutral[50] },
  texts: { flex: 1, gap: 2 },
  label: { ...fonts.regular, fontSize: fontSize.base, color: color.neutral[900] },
  danger: { ...fonts.semibold, color: color.dangerFg },
  value: { ...fonts.regular, fontSize: fontSize.sm, color: color.neutral[600] },
  warn: { ...fonts.medium, color: color.warningFg },
  chevron: { ...fonts.regular, fontSize: fontSize.lg, color: color.neutral[400] },
});
