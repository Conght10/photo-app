import { formatIncludesLines, type PackageIncludes } from '@shotbook/shared';
import { StyleSheet, Text, View } from 'react-native';
import { CheckIcon, ClockIcon, ImageIcon, PinIcon, SendIcon } from './icons';
import { color, spacing, text } from './tokens';

type IconComponent = typeof ClockIcon;
type Item = { key: string; label: string; Icon: IconComponent };

/** Thứ tự cố định của `formatIncludesLines`: ảnh → địa điểm → ngày trả ảnh → mục ghi thêm. */
const NUMERIC: { field: 'photoCount' | 'locationCount' | 'deliveryDays'; Icon: IconComponent }[] = [
  { field: 'photoCount', Icon: ImageIcon },
  { field: 'locationCount', Icon: PinIcon },
  { field: 'deliveryDays', Icon: SendIcon },
];

/** Ghép dòng chữ (do `formatIncludesLines` sinh) với icon; không tự dựng lại câu chữ. */
export function inclusionItems(includes: PackageIncludes, durationLabel?: string | null): Item[] {
  const lines = formatIncludesLines(includes);
  const items: Item[] = [];
  if (durationLabel) items.push({ key: 'duration', label: durationLabel, Icon: ClockIcon });
  let i = 0;
  for (const { field, Icon } of NUMERIC) {
    if (includes[field] === null) continue;
    items.push({ key: field, label: lines[i] ?? '', Icon });
    i += 1;
  }
  for (const extra of lines.slice(i))
    items.push({ key: `extra:${extra}`, label: extra, Icon: CheckIcon });
  return items;
}

/**
 * "Gói gồm gì" (docs/20 §2.31): lưới 2×2 trong thẻ gói hoặc hàng 3 ô; icon 20 accent + nhãn secondary, tối đa 2 dòng
 * (không cắt chữ khi tăng cỡ chữ). Mục chưa ghi không hiện (không "0 ảnh"); không còn mục nào → không vẽ gì.
 * `durationLabel` (vd. "2 giờ") do nơi gọi đưa vào, vì thời lượng nằm ngoài `PackageIncludes`.
 */
export function InclusionGrid({
  includes,
  durationLabel,
  columns = 2,
}: {
  includes: PackageIncludes;
  durationLabel?: string | null | undefined;
  columns?: 2 | 3;
}) {
  const items = inclusionItems(includes, durationLabel);
  if (items.length === 0) return null;
  return (
    <View style={styles.grid}>
      {items.map(({ key, label, Icon }) => (
        <View
          key={key}
          accessible
          accessibilityLabel={label}
          style={[styles.cell, columns === 3 ? styles.third : styles.half]}
        >
          <Icon size={20} color={color.accent} />
          <Text style={styles.label}>{label}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: spacing[3], columnGap: spacing[2] },
  cell: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing[2] },
  half: { flexBasis: '48%', flexGrow: 1 },
  third: { flexBasis: '30%', flexGrow: 1 },
  label: { ...text.secondary, flex: 1, color: color.neutral[900] },
});
