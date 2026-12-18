import type { PackageIncludes } from '@shotbook/shared';
import { StyleSheet, Text, View } from 'react-native';
import { Button } from './Button';
import { InclusionGrid } from './InclusionGrid';
import { color, radius, spacing, surface, text } from './tokens';
import { useReduceTransparency } from './useReduceTransparency';

type Props = {
  name: string;
  /** Mô tả cho khách; hiển thị cắt 2 dòng. */
  description?: string;
  includes: PackageIncludes;
  /** Thời lượng đã định dạng ("2 giờ") — hàng đầu của InclusionGrid. */
  durationLabel?: string | null | undefined;
  /** Giá đã định dạng theo docs/20 §3.1 ("1.500.000 ₫"). */
  priceLabel: string;
  /** "Cọc 450.000 ₫" / "Không cần cọc" (từ `formatPackageMeta`); `null` = chưa đủ dữ liệu để tính. */
  depositLabel?: string | null;
  /** Đang được chọn: viền accent 2px + nút đổi chữ. */
  selected?: boolean;
  /** Chữ nút "Chọn"; không đưa vào = không vẽ nút. */
  selectLabel?: string;
  selectedLabel?: string;
  onSelect?: () => void;
};

/**
 * Thẻ gói để chọn, phía khách (docs/20 §2.32): tên → mô tả (≤ 2 dòng) → InclusionGrid → đường kẻ → giá + cọc + nút "Chọn".
 * Dùng trong `LivePreview` ở M13 (không nhận chạm) và ở trang thợ phía khách. Không tự dựng chữ: mọi chuỗi do nơi gọi đưa vào.
 */
export function PackageCard({
  name,
  description,
  includes,
  durationLabel,
  priceLabel,
  depositLabel,
  selected = false,
  selectLabel,
  selectedLabel,
  onSelect,
}: Props) {
  const solid = useReduceTransparency();
  return (
    <View
      accessibilityState={{ selected }}
      style={[solid ? surface.cardSolid : surface.card, styles.card, selected && styles.selected]}
    >
      <Text style={styles.name}>{name}</Text>
      {description ? (
        <Text numberOfLines={2} style={text.secondary}>
          {description}
        </Text>
      ) : null}
      <InclusionGrid includes={includes} durationLabel={durationLabel} />
      <View style={styles.footer}>
        <View style={styles.price}>
          <Text style={styles.priceText}>{priceLabel}</Text>
          {depositLabel ? <Text style={text.secondary}>{depositLabel}</Text> : null}
        </View>
        {selectLabel ? (
          <Button
            compact
            variant="secondary"
            label={selected && selectedLabel ? selectedLabel : selectLabel}
            {...(onSelect ? { onPress: onSelect } : {})}
          />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing[3], padding: spacing[4], borderRadius: radius.card, borderWidth: 2 },
  selected: { borderColor: color.accent },
  name: text.cardTitle,
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[3],
    paddingTop: spacing[3],
    borderTopWidth: 1,
    borderTopColor: color.divider,
  },
  price: { flex: 1 },
  priceText: { ...text.cardTitle, ...text.numeric },
});
