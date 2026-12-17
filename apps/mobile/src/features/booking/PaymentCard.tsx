import { formatVnd } from '@shotbook/shared';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, Text, View } from 'react-native';
import type { OwnerBooking } from '@/lib/booking-model';
import { Card } from '@/ui/Card';
import { SectionHeader } from '@/ui/Text';
import { color, fonts, radius, text } from '@/ui/tokens';
import { bookingStrings as s } from './strings';

const STRIPES = 24;
/** Sọc chéo (xấp xỉ repeating-linear-gradient) bằng các điểm dừng cứng. */
const STRIPE_COLORS = Array.from({ length: STRIPES * 2 }, (_, i) =>
  Math.floor(i / 2) % 2 === 0 ? color.warm.stripeA : color.warm.stripeB,
);
const STRIPE_STOPS = Array.from({ length: STRIPES * 2 }, (_, i) =>
  i % 2 === 0 ? Math.floor(i / 2) / STRIPES : (Math.floor(i / 2) + 1) / STRIPES,
);

/**
 * Thanh tiến độ cọc (12, pill): phần đã cọc / tổng. Sọc hổ phách khi mới là khách báo (chưa xác nhận),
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
  return (
    <Card>
      <SectionHeader>{s.payment}</SectionHeader>
      <View
        accessibilityRole="progressbar"
        accessibilityLabel={s.depositProgressA11y}
        accessibilityValue={{ min: 0, max: 100, now: pct }}
        style={styles.track}
      >
        {pct > 0 ? (
          confirmed ? (
            <View style={[styles.fill, styles.fillDone, { width: `${pct}%` }]} />
          ) : (
            <LinearGradient
              colors={STRIPE_COLORS as unknown as [string, string, ...string[]]}
              locations={STRIPE_STOPS as unknown as [number, number, ...number[]]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={[styles.fill, { width: `${pct}%` }]}
            />
          )
        ) : null}
      </View>
      <View style={styles.rows}>
        <Row label={s.total} value={formatVnd(booking.totalVnd)} />
        <Row
          label={claimedOnly ? s.depositPending(booking.depositCode) : s.deposit(booking.depositCode)}
          value={formatVnd(booking.depositVnd)}
          valueColor={claimedOnly ? color.warm.label : undefined}
        />
        <View style={styles.divider} />
        <Row label={s.paid} value={formatVnd(booking.paidVnd)} strong />
        {booking.paidVnd > 0 ? <Row label={s.remaining} value={formatVnd(remaining)} /> : null}
      </View>
    </Card>
  );
}

function Row({
  label,
  value,
  strong = false,
  valueColor,
}: {
  label: string;
  value: string;
  strong?: boolean;
  valueColor?: string | undefined;
}) {
  return (
    <View style={styles.row}>
      <Text style={[styles.label, strong && styles.strongLabel]}>{label}</Text>
      <Text style={[styles.value, strong && styles.strongValue, valueColor ? { color: valueColor } : null]}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    height: 12,
    borderRadius: radius.pill,
    overflow: 'hidden',
    backgroundColor: color.divider,
  },
  fill: { height: 12 },
  fillDone: { backgroundColor: color.status.success.fg },
  rows: { gap: 10 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  label: { ...text.bodyMuted, fontSize: 15, flexShrink: 1 },
  value: { ...text.numeric, fontSize: 15, color: color.neutral[900] },
  strongLabel: { ...fonts.semibold, color: color.neutral[900] },
  strongValue: { ...fonts.display, fontSize: 17, fontVariant: ['tabular-nums'] },
  divider: { height: 1, backgroundColor: color.divider },
});
