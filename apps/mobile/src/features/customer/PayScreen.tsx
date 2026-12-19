// UI: K5 — chuyển cọc VietQR (T6, QR trên thẻ trắng đặc). ADR-006: không nói "đã thanh toán" trước khi thợ xác nhận.
import { buildVietQrPayload, findBank, formatVnd } from '@shotbook/shared';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { customerRepo } from '@/data/customer-repository';
import type { BookingPayment } from '@/data/customer-types';
import { Banner } from '@/ui/Banner';
import { BottomBar } from '@/ui/BottomBar';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { QrCode } from '@/ui/QrCode';
import { EmptyState, QueryView } from '@/ui/QueryView';
import { Screen } from '@/ui/Screen';
import { useToast } from '@/ui/Toast';
import { color, spacing, surface, text } from '@/ui/tokens';
import type { QueryState } from '@/lib/query-state';
import { CopyRow } from './CopyRow';
import { formatHoldDeadline, remainingMinutes } from './hold-time';
import { customerScreenStrings } from './strings';
import { useCustomerQuery } from './use-customer-query';

const s = customerScreenStrings.pay;
/** Tự tải lại mỗi 20 giây khi màn hiện (như W4). */
const REFRESH_MS = 20_000;

export function PayScreen({ bookingId }: { bookingId: string }) {
  const query = useCustomerQuery(() => customerRepo().getBookingPayment(bookingId), [bookingId], {
    everyMs: REFRESH_MS,
  });
  const fetchedAt = useRef(Date.now());
  useEffect(() => {
    if (query.status === 'success') fetchedAt.current = Date.now();
  }, [query]);

  // Hết chỗ chuyển cọc (hết hạn/đã duyệt/huỷ…): hiện trạng thái hiện tại của lịch thay vì QR.
  if (
    query.status === 'error' &&
    (query.error === 'INVALID_TRANSITION' || query.error === 'NOT_FOUND')
  )
    return <ClosedState bookingId={bookingId} />;

  const state: QueryState<BookingPayment> =
    query.status === 'success' ? { status: 'success', data: query.data } : { status: query.status };
  return (
    <Screen
      back={() => router.replace(`/appointments/${bookingId}`)}
      eyebrow={s.eyebrow}
      title={s.title}
    >
      <QueryView state={state} onRetry={query.reload}>
        {(p) => (
          <PayBody
            bookingId={bookingId}
            p={p}
            fetchedAt={fetchedAt.current}
            onClaimed={query.reload}
          />
        )}
      </QueryView>
    </Screen>
  );
}

function PayBody({
  bookingId,
  p,
  fetchedAt,
  onClaimed,
}: {
  bookingId: string;
  p: BookingPayment;
  fetchedAt: number;
  onClaimed: () => void;
}) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [claimed, setClaimed] = useState(p.clientClaimedPaid);
  const [error, setError] = useState(false);
  const [nowMs, setNowMs] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);
  const bank = findBank(p.payment.bankBin);
  const minutes = remainingMinutes(p.holdExpiresAt, p.serverNow, fetchedAt, nowMs);
  const qr = buildVietQrPayload({
    bankBin: p.payment.bankBin,
    accountNo: p.payment.accountNo,
    amountVnd: p.depositVnd,
    addInfo: p.depositCode,
  });
  const copied = () => toast.show(s.copied);

  const claim = async () => {
    if (busy || claimed) return;
    setBusy(true);
    setError(false);
    const r = await customerRepo().claimPaid(bookingId);
    setBusy(false);
    if (!r.ok) return setError(true);
    setClaimed(true);
    toast.show(s.claimedToast);
    onClaimed();
  };

  return (
    <>
      <Banner
        tone="warning"
        text={`${s.holdUntil(formatHoldDeadline(p.holdExpiresAt))}. ${s.countdown(minutes)}`}
      />
      <View style={styles.qrCard}>
        <QrCode
          value={qr}
          size={220}
          accessibilityLabel={s.qrA11y(formatVnd(p.depositVnd), p.payment.accountName)}
        />
      </View>
      <Card>
        <CopyRow label={s.bank} value={bank?.shortName ?? p.payment.bankBin} onCopied={copied} />
        <CopyRow label={s.account} value={p.payment.accountNo} onCopied={copied} />
        <CopyRow label={s.receiver} value={p.payment.accountName} onCopied={copied} />
        <CopyRow
          label={s.amount}
          value={formatVnd(p.depositVnd)}
          copyValue={String(p.depositVnd)}
          onCopied={copied}
        />
        <CopyRow label={s.content} value={p.depositCode} onCopied={copied} />
      </Card>
      <Banner tone="warning" text={s.checkName(p.payment.accountName)} />
      {claimed ? <Text style={[text.secondary, styles.muted]}>{s.claimedNote}</Text> : null}
      {error ? <Text style={[text.secondary, styles.error]}>{s.claimFailed}</Text> : null}
      <BottomBar>
        <Button
          size="lg"
          label={claimed ? s.claimed : s.iTransferred}
          disabled={claimed}
          loading={busy}
          onPress={() => void claim()}
        />
      </BottomBar>
    </>
  );
}

function ClosedState({ bookingId }: { bookingId: string }) {
  const query = useCustomerQuery(() => customerRepo().getBooking(bookingId), [bookingId]);
  const booking = query.status === 'success' ? query.data : null;
  const state: QueryState<unknown> =
    query.status === 'success' ? { status: 'success', data: query.data } : { status: query.status };
  return (
    <Screen back={() => router.replace('/appointments')} eyebrow={s.eyebrow} title={s.title}>
      <QueryView state={state} onRetry={query.reload}>
        {() =>
          booking ? (
            <EmptyState
              text={s.states[booking.status]}
              action={
                <View style={styles.actions}>
                  <Button
                    label={s.viewAppointment}
                    onPress={() => router.replace(`/appointments/${bookingId}`)}
                  />
                  {booking.status === 'expired' ? (
                    <Button
                      variant="secondary"
                      label={s.rebook}
                      onPress={() => router.replace(`/book/${booking.photographer.slug}`)}
                    />
                  ) : null}
                </View>
              }
            />
          ) : null
        }
      </QueryView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  // QR luôn nền trắng đặc, kể cả khi bật giảm trong suốt (docs/20 T6).
  qrCard: {
    alignSelf: 'center',
    padding: spacing[4],
    ...surface.cardSolid,
  },
  muted: { color: color.neutral[600] },
  error: { color: color.status.danger.fg },
  actions: { gap: spacing[2], alignSelf: 'stretch' },
});
