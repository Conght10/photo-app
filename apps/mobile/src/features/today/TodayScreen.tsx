// UI: M3 — giải quyết J1–J5 ngay tại màn (docs/19 §1). Thứ tự theo mức điểm nhấn E1 → E5 (docs/19 §3).
import { epochToLocalDate, formatVnd, type LocalDate } from '@shotbook/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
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
import { Avatar } from '@/ui/Avatar';
import { Banner } from '@/ui/Banner';
import { Button } from '@/ui/Button';
import { EmptyState, QueryView } from '@/ui/QueryView';
import { Screen } from '@/ui/Screen';
import { Card } from '@/ui/Card';
import { ScheduleRow } from '@/features/booking/ScheduleRow';
import { SectionHeader } from '@/ui/Text';
import { commonStrings } from '@/ui/strings';
import { color, fonts, spacing, text } from '@/ui/tokens';
import { NeedsActionCard } from './NeedsActionCard';
import { NextUpCard } from './NextUpCard';
import { todayStrings as s } from './strings';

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
      {...(sessionsToday !== null ? { title: s.headline(sessionsToday) } : {})}
      headerRight={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={s.profileA11y}
          onPress={() => router.push('/settings')}
          style={styles.profile}
        >
          <Avatar name={profile.displayName} size={44} />
        </Pressable>
      }
    >
      {/* E1 — bảo mật (BR-12) và "khách chưa thể cọc" luôn ở trên cùng */}
      {bankRecentlyChanged ? (
        <Banner tone="danger" text={s.bankChanged} onPress={() => router.push('/bank-account')} />
      ) : null}
      {profile.bank === null ? (
        <Banner text={s.missingBank} onPress={() => router.push('/bank-account')} />
      ) : null}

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
  const [notice, setNotice] = useState<string | null>(null);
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
    setNotice(r.ok ? doneText : commonStrings.repoErrors[r.error]);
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
        setNotice(s.done.reminded);
        return;
      }
    }
  };

  const claimedNeeds = needs.filter((n) => n.reason === 'claimed');
  const otherNeeds = needs.filter((n) => n.reason !== 'claimed');
  const pendingCount = needs.filter((n) => n.reason === 'pending').length;

  return (
    <>
      {notice ? <Banner tone="info" text={notice} /> : null}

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

      <View style={styles.bento}>
        <StatCard label={s.stats.pending} value={s.stats.pendingValue(pendingCount)} />
        <StatCard label={s.stats.collected} value={formatVnd(summary.collectedThisMonthVnd)} />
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

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <Card style={styles.stat}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  profile: { minWidth: 44, minHeight: 44 },
  section: { gap: spacing[3] },
  rows: { paddingVertical: spacing[1], paddingHorizontal: spacing[4], gap: 0 },
  bento: { flexDirection: 'row', gap: spacing[3] },
  stat: { flex: 1, padding: spacing[4], gap: 6 },
  statLabel: { ...text.bodyMuted, fontSize: 13 },
  statValue: { ...fonts.display, fontSize: 22, lineHeight: 30, fontVariant: ['tabular-nums'], color: color.neutral[900] },
});
