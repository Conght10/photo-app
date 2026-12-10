// UI: M3 — đầu trang kiểu editorial (số ngày serif lớn), nội dung thẻ trắng, nền gradient nhạt cho lớp kính.
import { epochToLocalDate, formatVnd, type LocalDate } from '@shotbook/shared';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { BookingCard } from '@/features/booking/BookingCard';
import type { OwnerBooking } from '@/lib/booking-model';
import { DEFAULT_TZ, formatTime, relativeDayLabel, toLocalDate, weekdayLong } from '@/lib/datetime';
import { computeNeedsAction, type NeedsActionItem } from '@/lib/needs-action';
import { summarizeToday } from '@/lib/today-summary';
import { useBookings, useProfile } from '@/mocks/store';
import { Avatar } from '@/ui/Avatar';
import { Banner } from '@/ui/Banner';
import { Button } from '@/ui/Button';
import { EmptyState, QueryView } from '@/ui/QueryView';
import { Screen } from '@/ui/Screen';
import { Body, SectionHeader, Title } from '@/ui/Text';
import { commonStrings } from '@/ui/strings';
import { color, fontSize, fonts, spacing } from '@/ui/tokens';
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
  today: LocalDate;
  onOpen: (b: OwnerBooking) => void;
}) {
  const summary = summarizeToday(bookings, today);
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
      <View style={styles.headline}>
        <Title>{s.headline(summary.sessionsToday)}</Title>
        <Body muted>{s.collected(formatVnd(summary.collectedThisMonthVnd))}</Body>
      </View>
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
  masthead: { flexDirection: 'row', alignItems: 'center', gap: spacing[3], paddingTop: spacing[2] },
  dayNumber: { ...fonts.display, fontSize: 56, lineHeight: 64, color: color.neutral[900] },
  dayMeta: { flex: 1, gap: 2 },
  dayMetaText: {
    ...fonts.semibold,
    fontSize: fontSize.xs,
    letterSpacing: 1.2,
    color: color.neutral[800],
  },
  headline: { gap: spacing[1], paddingBottom: spacing[1] },
  group: { gap: spacing[3] },
});
