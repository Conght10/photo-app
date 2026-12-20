import { formatVnd } from '@shotbook/shared';
import { Text } from 'react-native';
import type { PublicPackage } from '@/data/customer-types';
import { formatHoldTime } from '@/lib/datetime';
import { Banner } from '@/ui/Banner';
import { Card } from '@/ui/Card';
import { MoneyRow } from '@/ui/MoneyRow';
import { color, text } from '@/ui/tokens';
import { breakdown } from './booking-form';
import { customerScreenStrings } from './strings';

const s = customerScreenStrings.booking;

/** Khối Tiền + Lưu ý + Đồng ý của K3 (#7–#9). Chỉ hiển thị; server tính lại (BR-01). */
export function BookingMoney({
  pkg,
  holdHours,
  needsApproval,
  photographerName,
}: {
  pkg: PublicPackage;
  holdHours: number | null;
  needsApproval: boolean;
  photographerName: string;
}) {
  const m = breakdown(pkg);
  return (
    <>
      <Card>
        <Text style={text.cardTitle}>{s.moneyTitle}</Text>
        <MoneyRow label={s.price} value={formatVnd(m.total)} />
        {m.deposit > 0 ? (
          <>
            <MoneyRow label={s.deposit(pkg.depositPercent)} value={formatVnd(m.deposit)} />
            <MoneyRow label={s.remaining} value={formatVnd(m.remaining)} strong />
          </>
        ) : (
          <Text style={[text.secondary, { color: color.neutral[600] }]}>{s.noDeposit}</Text>
        )}
      </Card>
      {m.deposit > 0 && (needsApproval || pkg.requiresApproval || holdHours !== null) ? (
        <Banner
          tone="info"
          text={
            needsApproval
              ? s.newTierNotice
              : pkg.requiresApproval
                ? s.approvalNotice
                : s.holdNotice(formatHoldTime(holdHours ?? 0))
          }
        />
      ) : null}
      <Text style={[text.caption, { color: color.neutral[600] }]}>
        {s.consent(photographerName)}
      </Text>
    </>
  );
}
