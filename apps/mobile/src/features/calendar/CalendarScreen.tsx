// UI: M4 — bản đầu: xem theo tuần, chạm ngày để xem danh sách. Lịch tháng làm sau.
import { addDays, epochToLocalDate, type LocalDate } from '@shotbook/shared';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ScheduleRow } from '@/features/booking/ScheduleRow';
import type { OwnerBooking } from '@/lib/booking-model';
import {
  DEFAULT_TZ,
  formatMonthTitle,
  startOfWeek,
  toLocalDate,
  weekDays,
  weekdayLong,
} from '@/lib/datetime';
import { ownerStore, useBookings, useIsDayOff } from '@/data/store';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { DayStrip } from '@/ui/DayStrip';
import { ChevronLeftIcon, ChevronRightIcon } from '@/ui/icons';
import { EmptyState, QueryView } from '@/ui/QueryView';
import { Screen } from '@/ui/Screen';
import { commonStrings } from '@/ui/strings';
import { color, minTouch, spacing, text } from '@/ui/tokens';
import { calendarStrings as s } from './strings';

export function CalendarScreen({ nowMs = Date.now() }: { nowMs?: number }) {
  const query = useBookings();
  const isDayOff = useIsDayOff();
  const today = epochToLocalDate(nowMs, DEFAULT_TZ);
  const [selected, setSelected] = useState<LocalDate>(today);
  const monday = startOfWeek(selected);
  const week = weekDays(monday);
  const fmt = (d: LocalDate) => `${Number(d.slice(8))}/${Number(d.slice(5, 7))}`;
  const first = week[0] ?? selected;
  const last = week[week.length - 1] ?? selected;

  return (
    <Screen
      inTabs
      onRefresh={ownerStore.poll}
      eyebrow={formatMonthTitle(selected)}
      title={commonStrings.tabs.calendar}
    >
      <View style={styles.nav}>
        {startOfWeek(today) !== monday ? (
          <Button
            compact
            variant="ghost"
            label={s.backToToday}
            onPress={() => setSelected(today)}
          />
        ) : null}
        <Text style={styles.weekRange}>{s.weekRange(fmt(first), fmt(last))}</Text>
        <IconButton
          label={s.prevWeekA11y}
          glyph={<ChevronLeftIcon size={20} color={color.neutral[900]} />}
          onPress={() => setSelected(addDays(selected, -7))}
        />
        <IconButton
          label={s.nextWeekA11y}
          glyph={<ChevronRightIcon size={20} color={color.neutral[900]} />}
          onPress={() => setSelected(addDays(selected, 7))}
        />
      </View>
      <QueryView state={query} onRetry={query.retry}>
        {(bookings) => {
          const byDay = groupByDay(bookings);
          const dayList = (byDay.get(selected) ?? []).sort(
            (a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt),
          );
          return (
            <>
              <DayStrip
                days={week}
                selected={selected}
                onSelect={setSelected}
                isDayOff={isDayOff}
                a11yLabel={(label) => label}
              />
              <View style={styles.dayBlock}>
                <Text accessibilityRole="header" style={styles.dayTitle}>
                  {s.dayHeading(
                    weekdayLong(selected),
                    `${selected.slice(8)}/${selected.slice(5, 7)}`,
                    dayList.length,
                  )}
                </Text>
                {dayList.length === 0 ? (
                  <EmptyState
                    text={isDayOff(selected) ? s.emptyDayOff : s.emptyDay}
                    action={
                      !isDayOff(selected) ? (
                        <Button compact label={s.createBooking} onPress={() => router.push('/booking/new')} />
                      ) : undefined
                    }
                  />
                ) : (
                  <Card style={styles.rows}>
                    {dayList.map((b, i) => (
                      <ScheduleRow
                        key={b.id}
                        booking={b}
                        last={i === dayList.length - 1}
                        onPress={() => router.push(`/booking/${b.id}`)}
                      />
                    ))}
                  </Card>
                )}
              </View>
            </>
          );
        }}
      </QueryView>
    </Screen>
  );
}

function IconButton({
  label,
  glyph,
  onPress,
}: {
  label: string;
  glyph: ReactNode;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}
    >
      {glyph}
    </Pressable>
  );
}

function groupByDay(bookings: readonly OwnerBooking[]): Map<LocalDate, OwnerBooking[]> {
  const map = new Map<LocalDate, OwnerBooking[]>();
  for (const b of bookings) {
    const day = toLocalDate(b.startsAt);
    map.set(day, [...(map.get(day) ?? []), b]);
  }
  return map;
}

const styles = StyleSheet.create({
  nav: { flexDirection: 'row', alignItems: 'center', gap: spacing[1] },
  weekRange: { ...text.rowPrimary, flex: 1, textAlign: 'center' },
  iconButton: {
    width: minTouch,
    height: minTouch,
    borderRadius: minTouch / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.secondary,
  },
  pressed: { opacity: 0.6 },
  dayBlock: { gap: spacing[3] },
  dayTitle: text.cardTitle,
  rows: { paddingVertical: spacing[1], paddingHorizontal: spacing[4], gap: 0 },
});
