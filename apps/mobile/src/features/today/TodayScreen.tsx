// UI: M3
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { epochToLocalDate } from '@shotbook/shared';
import type { OwnerBooking } from '@/lib/booking-model';
import {
  DEFAULT_TZ,
  formatDayShort,
  formatTime,
  relativeDayLabel,
  toLocalDate,
} from '@/lib/datetime';
import { computeNeedsAction, type NeedsActionItem } from '@/lib/needs-action';
import { useBookings, useProfile } from '@/mocks/store';
import { BookingCard } from '@/features/booking/BookingCard';
import { Banner } from '@/ui/Banner';
import { Button } from '@/ui/Button';
import { Fab } from '@/ui/Fab';
import { EmptyState, QueryView } from '@/ui/QueryView';
import { Screen } from '@/ui/Screen';
import { SectionHeader, Title } from '@/ui/Text';
import { commonStrings } from '@/ui/strings';
import { todayStrings as s } from './strings';

const BANK_CHANGED_BANNER_MS = 24 * 3_600_000;

export function TodayScreen({ nowMs = Date.now() }: { nowMs?: number }) {
  const query = useBookings();
  const profile = useProfile();
  const today = epochToLocalDate(nowMs, DEFAULT_TZ);
  const open = (b: OwnerBooking) => router.push(`/booking/${b.id}`);

  const bankRecentlyChanged =
    profile.bankChangedAt !== null &&
    nowMs - Date.parse(profile.bankChangedAt) < BANK_CHANGED_BANNER_MS;

  return (
    <View style={styles.fill}>
      <Screen safeTop>
        <Title>{s.header(formatDayShort(today))}</Title>
        {/* BR-12: cảnh báo 24h sau khi đổi tài khoản nhận cọc */}
        {bankRecentlyChanged ? (
          <Banner tone="danger" text={s.bankChanged} onPress={() => router.push('/bank-account')} />
        ) : null}
        {profile.bank === null ? (
          <Banner text={s.missingBank} onPress={() => router.push('/bank-account')} />
        ) : null}
        {!profile.pushEnabled ? (
          <Banner tone="info" text={s.missingPush} onPress={() => router.push('/settings')} />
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
            <TodayContent bookings={bookings} nowMs={nowMs} today={today} onOpen={open} />
          )}
        </QueryView>
      </Screen>
      <Fab
        accessibilityLabel={commonStrings.newBookingA11y}
        onPress={() => router.push('/booking/new')}
      />
    </View>
  );
}

function TodayContent({
  bookings,
  nowMs,
  today,
  onOpen,
}: {
  bookings: OwnerBooking[];
  nowMs: number;
  today: string;
  onOpen: (b: OwnerBooking) => void;
}) {
  const needs = computeNeedsAction(bookings, nowMs);
  const needIds = new Set(needs.map((n) => n.booking.id));
  const upcoming = bookings
    .filter((b) => !needIds.has(b.id) && Date.parse(b.endsAt) > nowMs)
    .filter((b) => b.status === 'confirmed' || b.status === 'awaiting_deposit')
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));

  const groups = new Map<string, OwnerBooking[]>();
  for (const b of upcoming) {
    const day = toLocalDate(b.startsAt);
    groups.set(day, [...(groups.get(day) ?? []), b]);
  }

  return (
    <>
      {needs.length > 0 ? <SectionHeader>{s.needsAction(needs.length)}</SectionHeader> : null}
      {needs.map((item) => (
        <BookingCard
          key={item.booking.id}
          booking={item.booking}
          showDay
          caption={caption(item)}
          onPress={() => onOpen(item.booking)}
        />
      ))}
      {[...groups.entries()].map(([day, list]) => (
        <View key={day} style={styles.group}>
          <SectionHeader>{relativeDayLabel(day, today, commonStrings.days)}</SectionHeader>
          {list.map((b) => (
            <BookingCard key={b.id} booking={b} onPress={() => onOpen(b)} />
          ))}
        </View>
      ))}
    </>
  );
}

function caption({ booking, reason }: NeedsActionItem): string {
  if (reason === 'expiring' && booking.holdExpiresAt)
    return s.reason.expiring(formatTime(booking.holdExpiresAt));
  if (reason === 'expiring') return booking.packageName;
  return s.reason[reason];
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  group: { gap: 12 },
});
