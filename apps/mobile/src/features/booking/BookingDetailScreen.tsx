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
import { ContactButton, contactRowStyle } from '@/ui/ContactButton';
import { ChatIcon, PhoneIcon, PinIcon } from '@/ui/icons';
import { EmptyState, QueryView } from '@/ui/QueryView';
import { Screen } from '@/ui/Screen';
import { SectionHeader } from '@/ui/Text';
import { BottomBar } from '@/ui/BottomBar';
import { commonStrings } from '@/ui/strings';
import { color, fonts, spacing, text } from '@/ui/tokens';
import { ClaimedPanel } from './ClaimedPanel';
import { PaymentCard } from './PaymentCard';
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
          <Screen back>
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

  const primaryLabel =
    primary === 'confirmDeposit' ? s.confirmDepositCta(formatVnd(booking.depositVnd)) : primary ? actionLabel[primary] : null;

  return (
    <Screen
      back
      onRefresh={ownerStore.poll}
      eyebrow={s.eyebrow(booking.depositCode)}
      title={booking.clientName}
      subtitle={formatPhoneVn(booking.clientPhone)}
      headerExtra={<StatusChip status={booking.status} claimed={booking.claimedPaidAt !== null} />}
      bottomBar={
        primary && primaryLabel ? (
          <BottomBar>
            <Button size="lg" label={primaryLabel} onPress={() => run(primary)} />
          </BottomBar>
        ) : undefined
      }
    >
      {notice ? <Banner tone="info" text={notice} /> : null}
      {claimed ? <ClaimedPanel booking={booking} onCopied={() => setNotice(s.codeCopied)} /> : null}

      <Card>
        <SectionHeader>{s.shoot}</SectionHeader>
        <View style={styles.shoot}>
          <Text style={styles.when}>{when}</Text>
          <Text style={styles.meta}>
            {booking.packageName}
            {booking.location ? ` · ${booking.location}` : ''}
          </Text>
          {booking.note ? <Text style={styles.meta}>{`${s.note}: ${booking.note}`}</Text> : null}
        </View>
        <View style={styles.contactRow}>
          <ContactButton
            icon={PhoneIcon}
            label={s.call}
            accessibilityLabel={s.callA11y(booking.clientName)}
            onPress={() => callPhone(booking.clientPhone)}
          />
          <ContactButton
            icon={ChatIcon}
            label={s.zalo}
            accessibilityLabel={s.zaloA11y(booking.clientName)}
            onPress={() => openZalo(booking.clientPhone)}
          />
          {booking.location ? (
            <ContactButton
              icon={PinIcon}
              label={s.directions}
              accessibilityLabel={s.directionsA11y(booking.location)}
              onPress={() => openDirections(booking.location ?? '')}
            />
          ) : null}
        </View>
      </Card>

      <PaymentCard booking={booking} />

      {/* Dời lịch (chữ ink) trái · Huỷ/Từ chối (chữ đỏ, luôn hỏi lại — docs/19 §4) phải */}
      {others.length > 0 || destructive.length > 0 ? (
        <View style={styles.links}>
          <View style={styles.linkGroup}>
            {others.map((a) => (
              <Button key={a} compact variant="ghost" label={actionLabel[a]} onPress={() => run(a)} />
            ))}
          </View>
          <View style={styles.linkGroup}>
            {destructive.map((a) => (
              <Button key={a} compact variant="dangerText" label={actionLabel[a]} onPress={() => run(a)} />
            ))}
          </View>
        </View>
      ) : null}

      <SectionHeader>{s.history}</SectionHeader>
      <Card>
        {events.map((e) => (
          <Text key={e.id} style={styles.event}>{`${formatDayShort(toLocalDate(e.at))} · ${eventLabel[e.kind]}`}</Text>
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

const styles = StyleSheet.create({
  shoot: { gap: 4 },
  when: { ...fonts.display, fontSize: 18, lineHeight: 24, fontVariant: ['tabular-nums'], color: color.neutral[900] },
  meta: { ...text.bodyMuted, fontSize: 15, lineHeight: 22 },
  contactRow: contactRowStyle,
  links: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 4 },
  linkGroup: { flexDirection: 'row', gap: spacing[4] },
  event: { ...text.bodyMuted },
});
