import { StyleSheet, Text, View } from 'react-native';
import { color, fonts, spacing, text } from './tokens';

/**
 * Hàng "nhãn ← → số tiền" trong bảng tiền (docs/20 §2.13). `value` là chuỗi đã `formatVnd`.
 * `strong` = dòng tổng/đã thu (đậm); `tone="claimed"` = chờ thợ xác nhận (chữ ấm); `caption` = dòng chú thích dưới nhãn.
 */
export function MoneyRow({
  label,
  value,
  strong = false,
  tone = 'default',
  caption,
}: {
  label: string;
  value: string;
  strong?: boolean;
  tone?: 'default' | 'claimed';
  caption?: string;
}) {
  return (
    <View style={styles.row} accessible accessibilityLabel={`${label}: ${value}`}>
      <View style={styles.labels}>
        <Text style={[styles.label, strong && styles.strongLabel]}>{label}</Text>
        {caption ? <Text style={styles.caption}>{caption}</Text> : null}
      </View>
      <Text
        style={[
          strong ? styles.strongValue : styles.value,
          tone === 'claimed' ? { color: color.warm.label } : null,
        ]}
      >
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: spacing[2] },
  labels: { flexShrink: 1, gap: spacing[1] },
  label: { ...text.body, ...fonts.regular, color: color.neutral[600] },
  strongLabel: { ...fonts.semibold, color: color.neutral[900] },
  caption: { ...text.caption },
  value: { ...text.rowPrimary, ...text.numeric, textAlign: 'right' },
  strongValue: { ...text.cardTitle, fontVariant: ['tabular-nums'], textAlign: 'right' },
});
