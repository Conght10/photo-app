// UI: M5 — chi tiết lịch (T2). Chỉ giao diện; mọi chuyển trạng thái đi qua ownerStore.setBookingStatus.
import { formatPhoneVn, formatVnd } from '@shotbook/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { actionsFor, type BookingAction } from '@/lib/booking-actions';
import type { OwnerBooking } from '@/lib/booking-model';
import {
  formatDayShort,
  formatMoment,
  formatTimeRange,
  formatWhen,
  toLocalDate,
} from '@/lib/datetime';
import { ownerStore, useBookings, useEvents, useProfile } from '@/data/store';
import { Banner } from '@/ui/Banner';
import { BottomBar } from '@/ui/BottomBar';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { ConfirmDialog } from '@/ui/ConfirmDialog';
import { ContactButton, contactRowStyle } from '@/ui/ContactButton';
import { ChatIcon, PhoneIcon, PinIcon } from '@/ui/icons';
import { EmptyState, QueryView } from '@/ui/QueryView';
import { Screen } from '@/ui/Screen';
import { commonStrings } from '@/ui/strings';
import { SectionHeader } from '@/ui/Text';
import { useToast } from '@/ui/Toast';
import { color, spacing, text } from '@/ui/tokens';
import { ClaimedPanel } from './ClaimedPanel';
import { ConfirmDepositDialog } from './ConfirmDepositDialog';
import { PaymentCard } from './PaymentCard';
import { callPhone, copyAndOpenZalo, openDirections, openZalo } from './contact';
import { StatusChip } from './StatusChip';
import { actionLabel, bookingStrings as s, eventLabel } from './strings';

/** Việc chưa làm xong: ẩn hẳn khỏi màn (docs/20 §0.1 mục 2), không làm mờ, không hứa. */
const UNFINISHED: readonly BookingAction[] = ['sendPaymentLink'];
const ZALO_TOAST_MS = 8000;

type Confirm = 'cancel' | 'reject' | 'noShow';

const confirmCopy = {
  cancel: {
    title: s.cancelConfirmTitle,
    body: s.cancelConfirmBody,
    yes: s.cancelConfirmYes,
    no: s.keep,
  },
  reject: {
    title: s.rejectConfirmTitle,
    body: s.rejectConfirmBody,
    yes: s.rejectConfirmYes,
    no: s.keep,
  },
  noShow: {
    title: s.noShowConfirmTitle,
    body: s.noShowConfirmBody,
    yes: s.noShowConfirmYes,
    no: s.noShowKeep,
  },
} as const;

export function BookingDetailScreen({ id, nowMs = Date.now() }: { id: string; nowMs?: number }) {
  const query = useBookings();
  if (query.status !== 'success') {
    // Tải/lỗi nằm TRONG Screen để vẫn có nút quay lại, nền và vùng an toàn.
    return (
      <Screen back>
        <QueryView state={query} onRetry={query.retry}>
          {() => null}
        </QueryView>
      </Screen>
    );
  }
  const booking = query.data.find((b) => b.id === id);
  if (!booking) {
    return (
      <Screen back>
        <EmptyState
          text={s.notFound}
          action={
            <Button
              compact
              variant="secondary"
              label={s.backToToday}
              onPress={() => router.replace('/today')}
            />
          }
        />
      </Screen>
    );
  }
  return <BookingDetail booking={booking} nowMs={nowMs} />;
}

function BookingDetail({ booking, nowMs }: { booking: OwnerBooking; nowMs: number }) {
  const profile = useProfile();
  const toast = useToast();
  const [depositOpen, setDepositOpen] = useState(false);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const actions = actionsFor(booking, nowMs);
  const primary = actions.primary;
  // Tin gửi khách luôn ghi ngày cụ thể (không "Hôm nay"); màn hình dùng cách nói gần gũi.
  const whenAbsolute = `${formatDayShort(toLocalDate(booking.startsAt))} · ${formatTimeRange(booking.startsAt, booking.endsAt)}`;
  const when = formatWhen(booking.startsAt, booking.endsAt, { now: nowMs });
  const bookingLink = `${profile.appUrl}/b/${booking.publicToken}`;
  const allEvents = useEvents();
  const events = allEvents.filter((e) => e.bookingId === booking.id);

  /** Ghi qua RPC; lỗi thì nói rõ, không giả như đã xong. */
  const change = async (
    to: 'confirmed' | 'completed' | 'no_show' | 'cancelled',
    extra: { amountVnd?: number } = {},
  ): Promise<boolean> => {
    setBusy(true);
    setError(null);
    const r = await ownerStore.setBookingStatus(booking.id, to, extra);
    setBusy(false);
    if (r.ok) return true;
    if (r.error !== 'NETWORK') void ownerStore.refresh();
    setError(commonStrings.repoErrors[r.error]);
    return false;
  };

  const sendZaloConfirmation = async (amountVnd: number) => {
    await copyAndOpenZalo(
      booking.clientPhone,
      s.zaloMessage(booking.clientName, formatVnd(amountVnd), whenAbsolute, bookingLink),
    );
    toast.show(s.zaloCopied);
  };

  const confirmDeposit = async (amountVnd: number) => {
    const ok = await change('confirmed', { amountVnd });
    setDepositOpen(false);
    if (!ok) return;
    toast.show(s.depositDone, {
      actionLabel: s.zaloSuggest,
      onAction: () => void sendZaloConfirmation(amountVnd),
      durationMs: ZALO_TOAST_MS,
    });
  };

  const runConfirmed = async (kind: Confirm) => {
    const ok = await change(kind === 'noShow' ? 'no_show' : 'cancelled');
    setConfirm(null);
    if (ok) toast.show(kind === 'noShow' ? s.done.noShow : s.done.cancelled);
  };

  const run = async (action: BookingAction) => {
    switch (action) {
      case 'confirmDeposit':
        setDepositOpen(true);
        return;
      case 'approve':
        if (await change('confirmed')) toast.show(s.done.approved);
        return;
      case 'complete':
        if (await change('completed')) toast.show(s.done.completed);
        return;
      case 'noShow':
        setConfirm('noShow');
        return;
      case 'sendZaloConfirmation':
        await sendZaloConfirmation(booking.paidVnd || booking.depositVnd);
        return;
      case 'cancel':
      case 'reject':
        setConfirm(action);
        return;
      case 'reschedule':
        router.push({ pathname: '/booking/reschedule', params: { id: booking.id } });
        return;
      case 'sendPaymentLink':
        return;
    }
  };

  // Đã nhận tiền → huỷ cần ghi số tiền hoàn (BF-08), màn đó chưa có → ẩn thay vì hứa suông.
  const refundNeeded = booking.paidVnd > 0;
  const visible = actions.secondary.filter(
    (a) => !UNFINISHED.includes(a) && !(refundNeeded && (a === 'cancel' || a === 'reject')),
  );
  const destructive = visible.filter((a) => a === 'cancel' || a === 'reject');
  const others = visible.filter((a) => a !== 'cancel' && a !== 'reject');
  const claimed = booking.status === 'awaiting_deposit' && booking.claimedPaidAt !== null;
  const closedNote =
    booking.status === 'completed' ||
    booking.status === 'cancelled' ||
    booking.status === 'expired' ||
    booking.status === 'no_show'
      ? s.closedNote[booking.status]
      : null;

  const primaryLabel =
    primary === 'confirmDeposit'
      ? s.confirmDepositCta(formatVnd(booking.depositVnd))
      : primary
        ? actionLabel[primary]
        : null;
  const active = confirm ? confirmCopy[confirm] : null;

  return (
    <Screen
      back
      onRefresh={ownerStore.poll}
      eyebrow={s.eyebrow}
      title={booking.clientName}
      subtitle={formatPhoneVn(booking.clientPhone)}
      headerExtra={<StatusChip status={booking.status} claimed={booking.claimedPaidAt !== null} />}
      bottomBar={
        primary && primaryLabel ? (
          <BottomBar>
            <Button
              size="lg"
              label={primaryLabel}
              loading={busy && !depositOpen && !confirm}
              onPress={() => void run(primary)}
            />
          </BottomBar>
        ) : undefined
      }
    >
      {error ? <Banner tone="danger" text={error} /> : null}
      {closedNote ? <Banner tone="neutral" text={closedNote} /> : null}
      {claimed ? (
        <ClaimedPanel booking={booking} onCopied={() => toast.show(s.codeCopied)} />
      ) : null}

      <Card>
        <SectionHeader>{s.shoot}</SectionHeader>
        <View style={styles.shoot}>
          <Text style={styles.when}>{when}</Text>
          <Text style={styles.pkg}>{booking.packageName}</Text>
          {booking.location ? (
            <View style={styles.placeRow}>
              <PinIcon size={16} color={color.neutral[600]} />
              <Text style={styles.meta}>{booking.location}</Text>
            </View>
          ) : null}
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

      {events.length > 0 ? (
        <View style={styles.group}>
          <SectionHeader>{s.history}</SectionHeader>
          <Card>
            {events.map((e) => (
              <View key={e.id} style={styles.eventRow}>
                <Text style={styles.eventLabel}>{eventLabel[e.kind]}</Text>
                <Text style={styles.eventAt}>{formatMoment(e.at)}</Text>
              </View>
            ))}
          </Card>
        </View>
      ) : null}

      {/* Việc ít gặp ở cuối nội dung: chữ thường trái, chữ đỏ (luôn hỏi lại) phải. */}
      {others.length > 0 || destructive.length > 0 ? (
        <View style={styles.links}>
          <View style={styles.linkGroup}>
            {others.map((a) => (
              <Button
                key={a}
                compact
                variant="ghost"
                label={actionLabel[a]}
                onPress={() => void run(a)}
              />
            ))}
          </View>
          <View style={styles.linkGroup}>
            {destructive.map((a) => (
              <Button
                key={a}
                compact
                variant="dangerText"
                label={actionLabel[a]}
                onPress={() => void run(a)}
              />
            ))}
          </View>
        </View>
      ) : null}

      <ConfirmDepositDialog
        visible={depositOpen}
        depositCode={booking.depositCode}
        defaultAmountVnd={booking.depositVnd}
        loading={busy}
        onCancel={() => setDepositOpen(false)}
        onConfirm={(amountVnd) => void confirmDeposit(amountVnd)}
      />
      <ConfirmDialog
        visible={active !== null}
        title={active?.title ?? ''}
        {...(active ? { body: active.body } : {})}
        confirmLabel={active?.yes ?? ''}
        cancelLabel={active?.no ?? ''}
        tone="danger"
        loading={busy}
        onConfirm={() => confirm && void runConfirmed(confirm)}
        onCancel={() => setConfirm(null)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  shoot: { gap: spacing[1] },
  when: { ...text.cardTitle, ...text.numeric, fontWeight: text.cardTitle.fontWeight },
  pkg: text.rowPrimary,
  placeRow: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  meta: { ...text.secondary, flexShrink: 1 },
  contactRow: contactRowStyle,
  group: { gap: spacing[2] },
  eventRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: spacing[3],
  },
  eventLabel: { ...text.body, flexShrink: 1 },
  eventAt: { ...text.secondary, ...text.numeric, fontWeight: text.secondary.fontWeight },
  links: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: spacing[1] },
  linkGroup: { flexDirection: 'row', gap: spacing[4] },
});
