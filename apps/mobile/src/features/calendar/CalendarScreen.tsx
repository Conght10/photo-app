// UI: M4 — bản đầu: xem theo tuần, chạm ngày để xem danh sách. Lịch tháng làm sau.
import { addDays, epochToLocalDate, isOccupying, type LocalDate } from '@shotbook/shared';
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
import { ownerStore, useBookings, useIsDayOff } from '@/data/store';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { EmptyState, QueryView } from '@/ui/QueryView';
import { Screen } from '@/ui/Screen';
import { commonStrings } from '@/ui/strings';
import { color, fonts, minTouch, radius, spacing, text } from '@/ui/tokens';
import { calendarStrings as s } from './strings';

export function CalendarScreen({ nowMs = Date.now() }: { nowMs?: number }) {
  const query = useBookings();
  const isDayOff = useIsDayOff();
  const today = epochToLocalDate(nowMs, DEFAULT_TZ);
  const [selected, setSelected] = useState<LocalDate>(today);
  const monday = startOfWeek(selected);
  const week = weekDays(monday);
  const fmt = (d: LocalDate) => `${Number(d.slice(8))}/${Number(d.slice(5, 7))}`;
  const first = week[0];
  const last = week[week.length - 1];

  return (
    <Screen
      inTabs
      onRefresh={ownerStore.poll}
      {...(first && last ? { eyebrow: s.weekRange(fmt(first), fmt(last)) } : {})}
      title={commonStrings.tabs.calendar}
    >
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
                {week.map((day) => (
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
              <View style={styles.dayBlock}>
                <Text accessibilityRole="header" style={styles.dayTitle}>
                  {s.dayHeading(
                    weekdayLong(selected),
                    `${selected.slice(8)}/${selected.slice(5, 7)}`,
                    dayList.length,
                  )}
                </Text>
                {dayList.length === 0 ? (
                  <EmptyState text={isDayOff(selected) ? s.emptyDayOff : s.emptyDay} />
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
      style={[
        styles.cell,
        off && styles.cellOff,
        isToday && styles.cellToday,
        selected && styles.cellSelected,
      ]}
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
              {
                backgroundColor:
                  b.status === 'confirmed' ? color.status.success.fg : color.status.warning.fg,
              },
            ]}
          />
        ))}
      </View>
      {off ? (
        <Text style={[styles.offLabel, selected && styles.textSelected]}>{s.dayOff}</Text>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  nav: { flexDirection: 'row', alignItems: 'center', gap: spacing[1] },
  month: { ...fonts.bold, flex: 1, fontSize: 20, lineHeight: 26, color: color.neutral[900] },
  iconButton: {
    width: minTouch,
    height: minTouch,
    borderRadius: minTouch / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.secondary,
  },
  pressed: { opacity: 0.6 },
  iconGlyph: { ...fonts.medium, fontSize: 24, lineHeight: 26, color: color.neutral[900] },
  week: { flexDirection: 'row', gap: 6 },
  cell: {
    flex: 1,
    minHeight: minTouch + 32,
    alignItems: 'center',
    paddingVertical: spacing[2],
    gap: 2,
    borderRadius: radius.day,
    backgroundColor: color.secondary,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  cellOff: { backgroundColor: color.disabledBg },
  cellSelected: { backgroundColor: color.ink, borderColor: color.ink },
  cellToday: { borderColor: color.ink },
  wd: { ...fonts.semibold, fontSize: 12, color: color.neutral[600] },
  date: { ...text.cardTitle, ...text.numeric, color: color.neutral[900] },
  off: { textDecorationLine: 'line-through', color: color.disabledFg },
  textSelected: { color: color.white },
  dots: { flexDirection: 'row', gap: 3, minHeight: 6 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  offLabel: { ...fonts.medium, fontSize: 11, color: color.neutral[600] },
  dayBlock: { gap: spacing[3] },
  dayTitle: { ...fonts.bold, fontSize: 18, lineHeight: 24, color: color.neutral[900] },
  rows: { paddingVertical: spacing[1], paddingHorizontal: spacing[4], gap: 0 },
});
