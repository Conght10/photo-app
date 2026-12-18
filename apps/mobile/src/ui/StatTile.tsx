import { formatVnd } from '@shotbook/shared';
import { StyleSheet, Text, View } from 'react-native';
import { color, radius, spacing, surface, text } from './tokens';
import { useReduceTransparency } from './useReduceTransparency';

const MILLION = 1_000_000;
const TENTH_OF_MILLION = 100_000;

/** 16_400_000 → "16,4 tr"; 16_000_000 → "16 tr"; dưới 1 triệu → `formatVnd`. Chỉ dùng ở StatTile (docs/20 §2.38). */
export function formatVndShort(amountVnd: number): string {
  if (amountVnd < MILLION) return formatVnd(amountVnd);
  const tenths = Math.floor((amountVnd + TENTH_OF_MILLION / 2) / TENTH_OF_MILLION);
  const whole = Math.floor(tenths / 10);
  const frac = tenths % 10;
  return frac === 0 ? `${whole} tr` : `${whole},${frac} tr`;
}

type Item = {
  key: string;
  /** Số đã định dạng ("12", `formatVndShort(...)`). */
  value: string;
  /** "buổi chụp" / "dự kiến thu" / "chờ xử lý". */
  label: string;
  /** Nhãn truy cập thay cho `value` (tiền rút gọn phải đọc đủ số: `formatVnd`). */
  spokenValue?: string;
};

/** Một ô số tổng tuần: số `cardTitle` tabular + nhãn `caption`. Không dùng `keyNumber`. */
export function StatTile({ value, label, spokenValue }: Omit<Item, 'key'>) {
  return (
    <View accessible accessibilityLabel={`${spokenValue ?? value} ${label}`} style={styles.tile}>
      <Text style={[text.cardTitle, text.numeric]}>{value}</Text>
      <Text style={text.caption}>{label}</Text>
    </View>
  );
}

/** 3 ô trong một thẻ, ngăn bằng đường kẻ dọc (docs/20 §2.38). */
export function StatTileGroup({ items }: { items: readonly Item[] }) {
  const solid = useReduceTransparency();
  return (
    <View style={[solid ? surface.cardSolid : surface.card, styles.card]}>
      {items.map(({ key, ...tile }, i) => (
        <View key={key} style={[styles.cell, i > 0 && styles.divider]}>
          <StatTile {...tile} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', overflow: 'hidden', borderRadius: radius.card },
  cell: { flex: 1 },
  divider: { borderLeftWidth: 1, borderLeftColor: color.divider },
  tile: {
    alignItems: 'center',
    gap: spacing[1],
    paddingVertical: spacing[4],
    paddingHorizontal: spacing[2],
  },
});
