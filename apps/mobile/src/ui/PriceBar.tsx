import { formatVnd } from '@shotbook/shared';
import { StyleSheet, Text, View } from 'react-native';
import { BottomBar } from './BottomBar';
import { Button } from './Button';
import { customerStrings } from './customer-strings';
import { spacing, text } from './tokens';

type Props = {
  /** Nhãn trên số ("Giá từ" / "Cọc giữ lịch"). */
  label?: string;
  /** Số tiền (đồng, số nguyên); `null` = chưa có số để hiện (chỉ còn nút). */
  amountVnd: number | null;
  /** Dòng tóm tắt lựa chọn phía trên ("T7 19/12 · 09:00–11:00 · Chân dung"). */
  summary?: string;
  /** Một nút chính duy nhất ("Đặt lịch", "Giữ lịch", "Chọn gói"). */
  actionLabel: string;
  onAction: () => void;
  loading?: boolean;
  /** Còn thiếu lựa chọn (K3): nút vô hiệu + tóm tắt mờ. */
  disabled?: boolean;
};

/**
 * Thanh giá + nút phía khách (docs/20 §2.36), biến thể của `BottomBar`. Thợ chưa có gói đang nhận hoặc đang xem
 * trang của chính mình → KHÔNG render thanh (không nút vô hiệu); việc đó do nơi gọi quyết định.
 */
export function PriceBar({
  label = customerStrings.priceBar.from,
  amountVnd,
  summary,
  actionLabel,
  onAction,
  loading,
  disabled,
}: Props) {
  return (
    <BottomBar {...(summary ? { summary } : {})} {...(disabled ? { muted: true } : {})}>
      <View style={styles.row}>
        {amountVnd !== null ? (
          <View
            accessible
            accessibilityLabel={`${label}: ${formatVnd(amountVnd)}`}
            style={styles.price}
          >
            <Text style={text.caption}>{label}</Text>
            <Text style={[text.cardTitle, text.numeric]}>{formatVnd(amountVnd)}</Text>
          </View>
        ) : (
          <View style={styles.price} />
        )}
        <Button
          size="lg"
          compact
          label={actionLabel}
          onPress={onAction}
          {...(loading ? { loading } : {})}
          {...(disabled ? { disabled } : {})}
        />
      </View>
    </BottomBar>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing[4] },
  price: { flex: 1 },
});
