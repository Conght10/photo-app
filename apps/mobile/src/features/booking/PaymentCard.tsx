import { formatVnd } from '@shotbook/shared';
import { StyleSheet, Text, View } from 'react-native';
import type { OwnerBooking } from '@/lib/booking-model';
import { Card } from '@/ui/Card';
import { MoneyRow } from '@/ui/MoneyRow';
import { ProgressBar } from '@/ui/ProgressBar';
import { SectionHeader } from '@/ui/Text';
import { color, spacing, text } from '@/ui/tokens';
import { bookingStrings as s } from './strings';

/**
 * Tiến độ cọc: phần đã cọc / tổng. Sọc hổ phách khi mới là khách báo (chưa xác nhận),
 * đặc màu success khi thợ đã xác nhận (paidVnd > 0). Chưa báo gì → thanh rỗng.
 */
export function depositProgress(b: OwnerBooking): { pct: number; confirmed: boolean } {
  if (b.totalVnd <= 0) return { pct: 0, confirmed: false };
  const confirmed = b.paidVnd > 0;
  const part = confirmed ? b.paidVnd : b.claimedPaidAt ? b.depositVnd : 0;
  return { pct: Math.max(0, Math.min(100, Math.round((part / b.totalVnd) * 100))), confirmed };
}

export function PaymentCard({ booking }: { booking: OwnerBooking }) {
  const { pct, confirmed } = depositProgress(booking);
  const claimedOnly = !confirmed && booking.claimedPaidAt !== null;
  const remaining = Math.max(0, booking.totalVnd - booking.paidVnd);
  // Lịch đã huỷ/hết hạn: không còn cọc nào để theo dõi → bỏ thanh tiến độ.
  const showBar = booking.status !== 'cancelled' && booking.status !== 'expired';
  return (
    <Card>
      <SectionHeader>{s.payment}</SectionHeader>
      {showBar ? (
        <View style={styles.bar}>
          <ProgressBar
            variant="deposit"
            percent={pct}
            striped={claimedOnly}
            accessibilityLabel={s.depositProgressA11y}
          />
          {claimedOnly ? <Text style={styles.note}>{s.depositStripeNote}</Text> : null}
        </View>
      ) : null}
      <View style={styles.rows}>
        <MoneyRow label={s.total} value={formatVnd(booking.totalVnd)} />
        <MoneyRow
          label={s.deposit}
          value={formatVnd(booking.depositVnd)}
          {...(claimedOnly ? { tone: 'claimed' as const, caption: s.depositClaimedCaption } : {})}
        />
        <View style={styles.divider} />
        <MoneyRow label={s.paid} value={formatVnd(booking.paidVnd)} strong />
        {booking.paidVnd > 0 ? <MoneyRow label={s.remaining} value={formatVnd(remaining)} /> : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  bar: { gap: spacing[2] },
  note: text.caption,
  rows: { gap: spacing[3] },
  divider: { height: 1, backgroundColor: color.divider },
});
