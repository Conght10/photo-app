// UI: M5
import { formatPhoneVn, formatVnd } from '@shotbook/shared';
import { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { actionsFor, type BookingAction } from '@/lib/booking-actions';
import type { OwnerBooking } from '@/lib/booking-model';
import { formatDayShort, formatTimeRange, toLocalDate } from '@/lib/datetime';
import { ownerStore, useBookings, useEvents, useProfile } from '@/data/store';
import { Banner } from '@/ui/Banner';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { EmptyState, QueryView } from '@/ui/QueryView';
import { Screen } from '@/ui/Screen';
import { Body, SectionHeader, Strong, Title } from '@/ui/Text';
import { commonStrings } from '@/ui/strings';
import { color, fontSize, spacing, fonts } from '@/ui/tokens';
import { ClaimedPanel } from './ClaimedPanel';
import { ConfirmDepositDialog } from './ConfirmDepositDialog';
import { callPhone, copyAndOpenZalo, openDirections, openZalo } from './contact';
import { StatusChip } from './StatusChip';
import { actionLabel, bookingStrings as s, eventLabel } from './strings';

export function BookingDetailScreen({ id, nowMs = Date.now() }: { id: string; nowMs?: number }) {
  const query = useBookings();
  return (
    <QueryView state={query} onRetry={query.retry}>
      {(bookings) => {
        const booking = bookings.find((b) => b.id === id);
        return booking ? (
          <BookingDetail booking={booking} nowMs={nowMs} />
        ) : (
          <Screen>
            <EmptyState text={s.notFound} />
          </Screen>
        );
      }}
    </QueryView>
  );
}

function BookingDetail({ booking, nowMs }: { booking: OwnerBooking; nowMs: number }) {
  const profile = useProfile();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const actions = actionsFor(booking, nowMs);
  const primary = actions.primary;
  const when = `${formatDayShort(toLocalDate(booking.startsAt))} · ${formatTimeRange(booking.startsAt, booking.endsAt)}`;
  const bookingLink = `${profile.appUrl}/b/${booking.publicToken}`;
  const allEvents = useEvents();
  const events = allEvents.filter((e) => e.bookingId === booking.id);

  /** Ghi qua RPC; lỗi thì nói rõ, không giả như đã xong. */
  const change = async (
    to: 'confirmed' | 'completed' | 'no_show' | 'cancelled',
    extra: { amountVnd?: number } = {},
  ): Promise<boolean> => {
    const r = await ownerStore.setBookingStatus(booking.id, to, extra);
    if (r.ok) return true;
    if (r.error !== 'NETWORK') void ownerStore.refresh();
    setNotice(commonStrings.repoErrors[r.error]);
    return false;
  };

  const sendZaloConfirmation = async (amountVnd: number) => {
    await copyAndOpenZalo(
      booking.clientPhone,
      s.zaloMessage(booking.clientName, formatVnd(amountVnd), when, bookingLink),
    );
    setNotice(s.zaloCopied);
  };

  const confirmDeposit = async (amountVnd: number) => {
    setDialogOpen(false);
    if (!(await change('confirmed', { amountVnd }))) return;
    setNotice(s.depositDone);
    Alert.alert(s.depositDone, undefined, [
      { text: s.zaloSuggest, onPress: () => void sendZaloConfirmation(amountVnd) },
      { text: commonStrings.close, style: 'cancel' },
    ]);
  };

  const run = (action: BookingAction) => {
    switch (action) {
      case 'confirmDeposit':
        setDialogOpen(true);
        return;
      case 'approve':
        void change('confirmed');
        return;
      case 'complete':
        void change('completed');
        return;
      case 'noShow':
        void change('no_show');
        return;
      case 'sendZaloConfirmation':
        void sendZaloConfirmation(booking.paidVnd || booking.depositVnd);
        return;
      case 'cancel':
      case 'reject':
        // Đã nhận tiền → phải ghi số tiền hoàn (BF-08); màn nhập tiền hoàn chưa làm.
        if (booking.paidVnd > 0) {
          setNotice(s.notWiredYet);
          return;
        }
        Alert.alert(s.cancelConfirmTitle, s.cancelConfirmBody, [
          { text: s.keep, style: 'cancel' },
          {
            text: s.cancelConfirmYes,
            style: 'destructive',
            onPress: () => void change('cancelled'),
          },
        ]);
        return;
      case 'sendPaymentLink':
      case 'reschedule':
        setNotice(s.notWiredYet);
        return;
    }
  };

  const destructive = actions.secondary.filter((a) => a === 'cancel' || a === 'reject');
  const others = actions.secondary.filter((a) => a !== 'cancel' && a !== 'reject');
  const claimed = booking.status === 'awaiting_deposit' && booking.claimedPaidAt !== null;

  return (
    <Screen
      onRefresh={ownerStore.poll}
      footer={
        primary || actions.secondary.length > 0 ? (
          <>
            {primary ? <Button label={actionLabel[primary]} onPress={() => run(primary)} /> : null}
            {others.length > 0 ? (
              <View style={styles.secondaryRow}>
                {others.map((a) => (
                  <View key={a} style={styles.secondaryItem}>
                    <Button label={actionLabel[a]} variant="secondary" onPress={() => run(a)} />
                  </View>
                ))}
              </View>
            ) : null}
            {/* Huỷ/từ chối: chữ đỏ, tách riêng, luôn hỏi lại (docs/19 §4) */}
            {destructive.map((a) => (
              <Button key={a} label={actionLabel[a]} variant="dangerText" onPress={() => run(a)} />
            ))}
          </>
        ) : undefined
      }
    >
      <StatusChip status={booking.status} claimed={booking.claimedPaidAt !== null} />
      <Title>{booking.clientName}</Title>
      <Body muted>{formatPhoneVn(booking.clientPhone)}</Body>
      <View style={styles.contactRow}>
        <View style={styles.contactItem}>
          <Button
            variant="secondary"
            label={s.call}
            accessibilityLabel={s.callA11y(booking.clientName)}
            onPress={() => callPhone(booking.clientPhone)}
          />
        </View>
        <View style={styles.contactItem}>
          <Button
            variant="secondary"
            label={s.zalo}
            accessibilityLabel={s.zaloA11y(booking.clientName)}
            onPress={() => openZalo(booking.clientPhone)}
          />
        </View>
        {booking.location ? (
          <View style={styles.contactItem}>
            <Button
              variant="secondary"
              label={s.directions}
              accessibilityLabel={s.directionsA11y(booking.location)}
              onPress={() => openDirections(booking.location ?? '')}
            />
          </View>
        ) : null}
      </View>
      {notice ? <Banner tone="info" text={notice} /> : null}
      {claimed ? <ClaimedPanel booking={booking} onCopied={() => setNotice(s.codeCopied)} /> : null}

      <Card>
        <Strong>{booking.packageName}</Strong>
        <Body>{when}</Body>
        {booking.location ? <Body>{`${s.location}: ${booking.location}`}</Body> : null}
        {booking.note ? <Body muted>{`${s.note}: ${booking.note}`}</Body> : null}
      </Card>

      <Card>
        <MoneyRow label={s.total} value={booking.totalVnd} />
        <MoneyRow label={s.deposit(booking.depositCode)} value={booking.depositVnd} />
        <MoneyRow label={s.paid} value={booking.paidVnd} strong />
      </Card>

      <SectionHeader>{s.history}</SectionHeader>
      <Card>
        {events.map((e) => (
          <Body
            key={e.id}
            muted
          >{`${formatDayShort(toLocalDate(e.at))} · ${eventLabel[e.kind]}`}</Body>
        ))}
      </Card>

      <ConfirmDepositDialog
        visible={dialogOpen}
        depositCode={booking.depositCode}
        defaultAmountVnd={booking.depositVnd}
        onCancel={() => setDialogOpen(false)}
        onConfirm={(amountVnd) => void confirmDeposit(amountVnd)}
      />
    </Screen>
  );
}

function MoneyRow({
  label,
  value,
  strong = false,
}: {
  label: string;
  value: number;
  strong?: boolean;
}) {
  return (
    <View style={styles.moneyRow}>
      <Text style={styles.moneyLabel}>{label}</Text>
      <Text style={[styles.moneyValue, strong && styles.strong]}>{formatVnd(value)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  contactRow: { flexDirection: 'row', gap: spacing[2] },
  contactItem: { flex: 1 },
  secondaryRow: { flexDirection: 'row', gap: spacing[2] },
  secondaryItem: { flex: 1 },
  moneyRow: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing[2] },
  moneyLabel: {
    ...fonts.regular,
    fontSize: fontSize.base,
    color: color.neutral[600],
    flexShrink: 1,
  },
  moneyValue: {
    ...fonts.regular,
    fontSize: fontSize.base,
    color: color.neutral[900],
    fontVariant: ['tabular-nums'],
  },
  strong: { ...fonts.bold },
});
