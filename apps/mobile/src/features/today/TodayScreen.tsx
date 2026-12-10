// UI: M3 — giải quyết J1–J5 ngay tại màn (docs/19 §1). Thứ tự theo mức điểm nhấn E1 → E5 (docs/19 §3).
import { epochToLocalDate, formatVnd, type LocalDate } from '@shotbook/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ConfirmDepositDialog } from '@/features/booking/ConfirmDepositDialog';
import { copyAndOpenZalo, openZalo } from '@/features/booking/contact';
import { ScheduleRow } from '@/features/booking/ScheduleRow';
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
import { mockStore, useBookings, useProfile } from '@/mocks/store';
import { Avatar } from '@/ui/Avatar';
import { Banner } from '@/ui/Banner';
import { Button } from '@/ui/Button';
import { EmptyState, QueryView } from '@/ui/QueryView';
import { Screen } from '@/ui/Screen';
import { Body, SectionHeader, Title } from '@/ui/Text';
import { commonStrings } from '@/ui/strings';
import { color, fontSize, fonts, spacing } from '@/ui/tokens';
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

  return (
    <Screen inTabs backdrop>
      <View style={styles.masthead}>
        <Text style={styles.dayNumber}>{Number(today.slice(8))}</Text>
        <View style={styles.dayMeta}>
          <Text style={styles.dayMetaText}>{weekdayLong(today).toUpperCase()}</Text>
          <Text style={styles.dayMetaText}>{s.month(Number(today.slice(5, 7))).toUpperCase()}</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={s.profileA11y}
          onPress={() => router.push('/settings')}
        >
          <Avatar name={profile.displayName} size={44} />
        </Pressable>
      </View>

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
  const groups = new Map<string, OwnerBooking[]>();
  for (const b of upcoming) {
    const day = toLocalDate(b.startsAt);
    groups.set(day, [...(groups.get(day) ?? []), b]);
  }

  const zaloTo = (b: OwnerBooking, message: string) => {
    void copyAndOpenZalo(b.clientPhone, message);
  };

  const act = ({ booking, reason }: NeedsActionItem) => {
    switch (reason) {
      case 'claimed':
        setConfirming(booking);
        return;
      case 'pending':
        mockStore.updateBooking(booking.id, { status: 'confirmed' });
        setNotice(s.done.approved(booking.clientName));
        return;
      case 'unfinished':
        mockStore.updateBooking(booking.id, { status: 'completed' });
        setNotice(s.done.completed(booking.clientName));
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

  return (
    <>
      <View style={styles.headline}>
        <Title>{s.headline(summary.sessionsToday)}</Title>
        <Body muted>{s.collected(formatVnd(summary.collectedThisMonthVnd))}</Body>
      </View>
      {notice ? <Banner tone="info" text={notice} /> : null}

      {nextUp ? (
        <NextUpCard
          booking={nextUp}
          dayLabel={relativeDayLabel(toLocalDate(nextUp.startsAt), today, commonStrings.days)}
          onOpen={() => open(nextUp)}
          onZalo={() => openZalo(nextUp.clientPhone)}
        />
      ) : null}

      {needs.length > 0 ? (
        <View style={styles.section}>
          <SectionHeader>{s.needsAction(needs.length)}</SectionHeader>
          {needs.map((item) => (
            <NeedsActionCard
              key={item.booking.id}
              item={item}
              onOpen={() => open(item.booking)}
              onAction={() => act(item)}
            />
          ))}
        </View>
      ) : null}

      {[...groups.entries()].map(([day, list]) => (
        <View key={day} style={styles.section}>
          <SectionHeader>{relativeDayLabel(day, today, commonStrings.days)}</SectionHeader>
          {list.map((b) => (
            <ScheduleRow key={b.id} booking={b} onPress={() => open(b)} />
          ))}
        </View>
      ))}

      {confirming ? (
        <ConfirmDepositDialog
          visible
          depositCode={confirming.depositCode}
          defaultAmountVnd={confirming.depositVnd}
          onCancel={() => setConfirming(null)}
          onConfirm={(amountVnd) => {
            mockStore.updateBooking(confirming.id, {
              status: 'confirmed',
              paidVnd: confirming.paidVnd + amountVnd,
            });
            setNotice(s.done.confirmed(confirming.clientName));
            setConfirming(null);
          }}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  masthead: { flexDirection: 'row', alignItems: 'center', gap: spacing[3], paddingTop: spacing[2] },
  dayNumber: { ...fonts.display, fontSize: 56, lineHeight: 64, color: color.neutral[900] },
  dayMeta: { flex: 1, gap: 2 },
  dayMetaText: {
    ...fonts.semibold,
    fontSize: fontSize.xs,
    letterSpacing: 1.2,
    color: color.neutral[800],
  },
  headline: { gap: spacing[1] },
  section: { gap: spacing[3], marginTop: spacing[3] },
});
