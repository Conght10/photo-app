// UI: M4 — bản đầu: xem theo tuần, chạm ngày để xem danh sách. Lịch tháng làm sau.
import {
  addDays,
  epochToLocalDate,
  isOccupying,
  weekdayOf,
  type LocalDate,
} from '@shotbook/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ScheduleRow } from '@/features/booking/ScheduleRow';
import type { OwnerBooking } from '@/lib/booking-model';
import {
  DEFAULT_TZ,
  startOfWeek,
  toLocalDate,
  weekDays,
  weekdayLong,
  weekdayShort,
} from '@/lib/datetime';
import { mockAvailability, mockTimeOffDays } from '@/mocks/data';
import { useBookings } from '@/mocks/store';
import { Button } from '@/ui/Button';
import { EmptyState, QueryView } from '@/ui/QueryView';
import { Screen } from '@/ui/Screen';
import { SectionHeader, Title } from '@/ui/Text';
import { commonStrings } from '@/ui/strings';
import { color, fontSize, minTouch, radius, spacing, fonts } from '@/ui/tokens';
import { calendarStrings as s } from './strings';

const WORKING_WEEKDAYS = new Set(mockAvailability.map((r) => r.weekday));

export function CalendarScreen({ nowMs = Date.now() }: { nowMs?: number }) {
  const query = useBookings();
  const today = epochToLocalDate(nowMs, DEFAULT_TZ);
  const [selected, setSelected] = useState<LocalDate>(today);
  const monday = startOfWeek(selected);

  return (
    <Screen inTabs backdrop>
      <Title>{commonStrings.tabs.calendar}</Title>
      <View style={styles.nav}>
        <Text style={styles.month} accessibilityRole="header">
          {s.monthTitle(Number(selected.slice(5, 7)), Number(selected.slice(0, 4)))}
        </Text>
        {startOfWeek(today) !== monday ? (
          <Button
            compact
            variant="ghost"
            label={s.backToToday}
            onPress={() => setSelected(today)}
          />
        ) : null}
        <IconButton
          label={s.prevWeekA11y}
          glyph="‹"
          onPress={() => setSelected(addDays(selected, -7))}
        />
        <IconButton
          label={s.nextWeekA11y}
          glyph="›"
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
              <View style={styles.week}>
                {weekDays(monday).map((day) => (
                  <DayCell
                    key={day}
                    day={day}
                    selected={day === selected}
                    isToday={day === today}
                    off={isDayOff(day)}
                    bookings={byDay.get(day) ?? []}
                    onPress={() => setSelected(day)}
                  />
                ))}
              </View>
              <SectionHeader>
                {s.dayHeading(
                  weekdayLong(selected),
                  `${selected.slice(8)}/${selected.slice(5, 7)}`,
                  dayList.length,
                )}
              </SectionHeader>
              {dayList.length === 0 ? (
                <EmptyState text={isDayOff(selected) ? s.emptyDayOff : s.emptyDay} />
              ) : (
                dayList.map((b) => (
                  <ScheduleRow
                    key={b.id}
                    booking={b}
                    onPress={() => router.push(`/booking/${b.id}`)}
                  />
                ))
              )}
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
  glyph: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}
    >
      <Text style={styles.iconGlyph}>{glyph}</Text>
    </Pressable>
  );
}

function isDayOff(day: LocalDate): boolean {
  return mockTimeOffDays.has(day) || !WORKING_WEEKDAYS.has(weekdayOf(day));
}

function groupByDay(bookings: readonly OwnerBooking[]): Map<LocalDate, OwnerBooking[]> {
  const map = new Map<LocalDate, OwnerBooking[]>();
  for (const b of bookings) {
    const day = toLocalDate(b.startsAt);
    map.set(day, [...(map.get(day) ?? []), b]);
  }
  return map;
}

function DayCell({
  day,
  selected,
  isToday,
  off,
  bookings,
  onPress,
}: {
  day: LocalDate;
  selected: boolean;
  isToday: boolean;
  off: boolean;
  bookings: OwnerBooking[];
  onPress: () => void;
}) {
  const active = bookings.filter((b) => isOccupying(b.status));
  const label = `${weekdayShort(day)} ${day.slice(8)}/${day.slice(5, 7)}`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={s.dayA11y(label, active.length, off)}
      onPress={onPress}
      style={[styles.cell, selected && styles.cellSelected, isToday && styles.cellToday]}
    >
      <Text style={[styles.wd, selected && styles.textSelected]}>{weekdayShort(day)}</Text>
      <Text style={[styles.date, off && styles.off, selected && styles.textSelected]}>
        {day.slice(8)}
      </Text>
      <View style={styles.dots}>
        {active.slice(0, 3).map((b) => (
          <View
            key={b.id}
            style={[
              styles.dot,
              { backgroundColor: b.status === 'confirmed' ? color.success : color.warning },
            ]}
          />
        ))}
      </View>
      {off ? <Text style={styles.offLabel}>{s.dayOff}</Text> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  nav: { flexDirection: 'row', alignItems: 'center', gap: spacing[1] },
  month: { ...fonts.semibold, flex: 1, fontSize: fontSize.base, color: color.neutral[900] },
  iconButton: {
    width: minTouch,
    height: minTouch,
    borderRadius: minTouch / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: color.neutral[200],
  },
  pressed: { opacity: 0.6 },
  iconGlyph: { ...fonts.medium, fontSize: 22, lineHeight: 24, color: color.neutral[900] },
  week: { flexDirection: 'row', gap: spacing[1] },
  cell: {
    flex: 1,
    minHeight: minTouch + 28,
    alignItems: 'center',
    paddingVertical: spacing[2],
    gap: 2,
    borderRadius: radius.card,
    backgroundColor: color.white,
    borderWidth: 1,
    borderColor: color.neutral[100],
  },
  cellSelected: { backgroundColor: color.primary, borderColor: color.primary },
  cellToday: { borderColor: color.primary, borderWidth: 2 },
  wd: { ...fonts.regular, fontSize: fontSize.xs, color: color.neutral[600] },
  date: { ...fonts.bold, fontSize: fontSize.base, color: color.neutral[900] },
  off: { textDecorationLine: 'line-through', color: color.neutral[400] },
  textSelected: { color: color.white },
  dots: { flexDirection: 'row', gap: 2, minHeight: 6 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  offLabel: { ...fonts.regular, fontSize: 10, color: color.neutral[600] },
});
