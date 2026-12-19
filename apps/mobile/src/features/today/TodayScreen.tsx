// UI: M3 — giải quyết J1–J5 ngay tại màn (docs/19 §1). Thứ tự theo mức điểm nhấn E1 → E5 (docs/19 §3).
import { epochToLocalDate, formatVnd, type LocalDate } from '@shotbook/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ConfirmDepositDialog } from '@/features/booking/ConfirmDepositDialog';
import { copyAndOpenZalo, openZalo } from '@/features/booking/contact';
import { bookingStrings } from '@/features/booking/strings';
import type { OwnerBooking } from '@/lib/booking-model';
import {
  DEFAULT_TZ,
  formatDayShort,
  formatTime,
  formatTimeRange,
  relativeDayLabel,
  toLocalDate,
  weekdayLong,
} from '@/lib/datetime';
import { computeNeedsAction, pickNextUp, type NeedsActionItem } from '@/lib/needs-action';
import { summarizeToday } from '@/lib/today-summary';
import { ownerStore, useBookings, useProfile } from '@/data/store';
import { Banner } from '@/ui/Banner';
import { Button } from '@/ui/Button';
import { EmptyState, QueryView } from '@/ui/QueryView';
import { Screen } from '@/ui/Screen';
import { Card } from '@/ui/Card';
import { ScheduleRow } from '@/features/booking/ScheduleRow';
import { SectionHeader } from '@/ui/Text';
import { useToast } from '@/ui/Toast';
import { commonStrings } from '@/ui/strings';
import { spacing } from '@/ui/tokens';
import { NeedsActionCard } from './NeedsActionCard';
import { NextUpCard } from './NextUpCard';
import { todayStrings as s } from './strings';
import { ownerReviewStrings as rv } from '@/features/settings/owner-reviews-strings';

const BANK_CHANGED_BANNER_MS = 24 * 3_600_000;

export function TodayScreen({ nowMs = Date.now() }: { nowMs?: number }) {
  const query = useBookings();
  const profile = useProfile();
  const today = epochToLocalDate(nowMs, DEFAULT_TZ);
  const bankRecentlyChanged =
    profile.bankChangedAt !== null &&
    nowMs - Date.parse(profile.bankChangedAt) < BANK_CHANGED_BANNER_MS;

  const sessionsToday =
    query.status === 'success' ? summarizeToday(query.data, today).sessionsToday : null;

  return (
    <Screen
      inTabs
      onRefresh={ownerStore.poll}
      eyebrow={s.dateEyebrow(weekdayLong(today), Number(today.slice(8)), Number(today.slice(5, 7)))}
      title={s.title}
      {...(sessionsToday !== null ? { subtitle: s.sessionCount(sessionsToday) } : {})}
    >
      {/* E1 — bảo mật (BR-12) và "khách chưa thể cọc" luôn ở trên cùng */}
      {bankRecentlyChanged ? (
        <Banner tone="danger" text={s.bankChanged} onPress={() => router.push('/bank-account')} />
      ) : null}
      {profile.bank === null ? (
        <Banner text={s.missingBank} onPress={() => router.push('/bank-account')} />
      ) : null}

      <Button label={rv.title} variant='ghost' compact onPress={() => router.push('/owner-reviews')} />


      <QueryView
        state={query}
        onRetry={query.retry}
        isEmpty={(list) => list.length === 0}
        empty={
          <EmptyState
            text={s.empty}
            action={<Button label={s.share} compact onPress={() => router.push('/share')} />}
          />
        }
      >
        {(bookings) => (
          <TodayContent bookings={bookings} nowMs={nowMs} today={today} appUrl={profile.appUrl} />
        )}
      </QueryView>

      {/* E5 — gợi ý cài đặt nằm cuối, không chen trước việc cần làm */}
      {!profile.pushEnabled ? (
        <Banner tone="info" text={s.missingPush} onPress={() => router.push('/settings')} />
      ) : null}
    </Screen>
  );
}

function TodayContent({
  bookings,
  nowMs,
  today,
  appUrl,
}: {
  bookings: OwnerBooking[];
  nowMs: number;
  today: LocalDate;
  appUrl: string;
}) {
  const toast = useToast();
  const [confirming, setConfirming] = useState<OwnerBooking | null>(null);
  const open = (b: OwnerBooking) => router.push(`/booking/${b.id}`);

  const summary = summarizeToday(bookings, today);
  const needs = computeNeedsAction(bookings, nowMs);
  const needIds = new Set(needs.map((n) => n.booking.id));
  const nextUp = pickNextUp(bookings, nowMs, needIds);
  const shown = new Set([...needIds, ...(nextUp ? [nextUp.id] : [])]);
  const upcoming = bookings
    .filter((b) => !shown.has(b.id) && Date.parse(b.endsAt) > nowMs)
    .filter((b) => b.status === 'confirmed' || b.status === 'awaiting_deposit')
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));

  const zaloTo = (b: OwnerBooking, message: string) => {
    void copyAndOpenZalo(b.clientPhone, message);
  };

  /** Ghi qua RPC owner_set_booking_status; báo kết quả thật (không báo xong trước khi server nhận). */
  const change = async (
    booking: OwnerBooking,
    to: 'confirmed' | 'completed',
    doneText: string,
    amountVnd?: number,
  ) => {
    const r = await ownerStore.setBookingStatus(
      booking.id,
      to,
      amountVnd === undefined ? {} : { amountVnd },
    );
    if (!r.ok && r.error !== 'NETWORK') void ownerStore.refresh();
    toast.show(r.ok ? doneText : commonStrings.repoErrors[r.error]);
  };

  const act = ({ booking, reason }: NeedsActionItem) => {
    switch (reason) {
      case 'claimed':
        setConfirming(booking);
        return;
      case 'pending':
        void change(booking, 'confirmed', s.done.approved(booking.clientName));
        return;
      case 'unfinished':
        void change(booking, 'completed', s.done.completed(booking.clientName));
        return;
      case 'expiring': {
        const when = `${formatDayShort(toLocalDate(booking.startsAt))} ${formatTimeRange(booking.startsAt, booking.endsAt)}`;
        const expires = booking.holdExpiresAt ? formatTime(booking.holdExpiresAt) : '';
        zaloTo(
          booking,
          bookingStrings.reminderMessage(
            booking.clientName,
            when,
            expires,
            formatVnd(booking.depositVnd),
            `${appUrl}/b/${booking.publicToken}`,
          ),
        );
        toast.show(s.done.reminded);
        return;
      }
    }
  };

  const claimedNeeds = needs.filter((n) => n.reason === 'claimed');
  const otherNeeds = needs.filter((n) => n.reason !== 'claimed');
  return (
    <>
      {needs.length > 0 ? (
        <View style={styles.section}>
          <SectionHeader>{s.needsAction(needs.length)}</SectionHeader>
          {claimedNeeds.map((item) => (
            <NeedsActionCard
              key={item.booking.id}
              item={item}
              onOpen={() => open(item.booking)}
              onAction={() => act(item)}
            />
          ))}
          {otherNeeds.length > 0 ? (
            <Card style={styles.rows}>
              {otherNeeds.map((item, i) => (
                <NeedsActionCard
                  key={item.booking.id}
                  item={item}
                  last={i === otherNeeds.length - 1}
                  onOpen={() => open(item.booking)}
                  onAction={() => act(item)}
                />
              ))}
            </Card>
          ) : null}
        </View>
      ) : null}

      {nextUp ? (
        <NextUpCard
          booking={nextUp}
          dayLabel={relativeDayLabel(toLocalDate(nextUp.startsAt), today, commonStrings.days)}
          onOpen={() => open(nextUp)}
          onZalo={() => openZalo(nextUp.clientPhone)}
        />
      ) : null}

      <View style={styles.collected}>
        <Text>{s.stats.collected(Number(today.slice(5, 7)))}</Text>
        <Text>{formatVnd(summary.collectedThisMonthVnd)}</Text>
      </View>

      {upcoming.length > 0 ? (
        <View style={styles.section}>
          <SectionHeader>{s.later}</SectionHeader>
          <Card style={styles.rows}>
            {upcoming.map((b, i) => (
              <ScheduleRow
                key={b.id}
                booking={b}
                last={i === upcoming.length - 1}
                caption={`${relativeDayLabel(toLocalDate(b.startsAt), today, commonStrings.days)} · ${b.packageName}`}
                onPress={() => open(b)}
              />
            ))}
          </Card>
        </View>
      ) : null}

      {confirming ? (
        <ConfirmDepositDialog
          visible
          depositCode={confirming.depositCode}
          defaultAmountVnd={confirming.depositVnd}
          onCancel={() => setConfirming(null)}
          onConfirm={(amountVnd) => {
            void change(
              confirming,
              'confirmed',
              s.done.confirmed(confirming.clientName),
              amountVnd,
            );
            setConfirming(null);
          }}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing[3] },
  rows: { paddingVertical: spacing[1], paddingHorizontal: spacing[4], gap: 0 },
  collected: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: spacing[3] },
});
