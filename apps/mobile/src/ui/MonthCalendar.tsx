import { addDays, diffDays, weekdayOf, type LocalDate } from '@shotbook/shared';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatDayShort, formatMonthTitle } from '@/lib/datetime';
import { customerStrings } from './customer-strings';
import { ChevronLeftIcon, ChevronRightIcon } from './icons';
import { color, minTouch, radius, spacing, text } from './tokens';

const firstOfMonth = (date: LocalDate): LocalDate => `${date.slice(0, 8)}01`;
/** Ngày 1 của tháng kế (cộng 31 ngày từ ngày 1 luôn rơi vào tháng kế). */
const nextMonthStart = (first: LocalDate): LocalDate => firstOfMonth(addDays(first, 31));
const prevMonthStart = (first: LocalDate): LocalDate => firstOfMonth(addDays(first, -1));

type Props = {
  /** Ngày bất kỳ trong tháng đang xem. */
  month: LocalDate;
  onMonthChange: (firstDay: LocalDate) => void;
  today: LocalDate;
  selected?: LocalDate | undefined;
  onSelect: (day: LocalDate) => void;
  /** Ngày sớm nhất / muộn nhất chọn được (khung đặt trước, BR-02); ngoài khung = vô hiệu. */
  minDate?: LocalDate;
  maxDate?: LocalDate;
};

/** Lưới tháng 7 cột, T2 đầu tuần (docs/20 §2.46): ô 44; chọn = ink; hôm nay = viền accent; ngoài khung = vô hiệu. */
export function MonthCalendar({
  month,
  onMonthChange,
  today,
  selected,
  onSelect,
  minDate,
  maxDate,
}: Props) {
  const s = customerStrings.monthCalendar;
  const first = firstOfMonth(month);
  const next = nextMonthStart(first);
  const dayCount = diffDays(first, next);
  const lead = (weekdayOf(first) + 6) % 7;
  const cells: (LocalDate | null)[] = [
    ...Array.from({ length: lead }, () => null),
    ...Array.from({ length: dayCount }, (_, i) => addDays(first, i)),
  ];
  while (cells.length % 7 !== 0) cells.push(null);
  const rows = Array.from({ length: cells.length / 7 }, (_, r) => cells.slice(r * 7, r * 7 + 7));

  const outOfRange = (day: LocalDate) =>
    (minDate !== undefined && diffDays(minDate, day) < 0) ||
    (maxDate !== undefined && diffDays(day, maxDate) < 0);
  const canGoPrev = minDate === undefined || diffDays(minDate, addDays(first, -1)) >= 0;
  const canGoNext = maxDate === undefined || diffDays(next, maxDate) >= 0;

  return (
    <View style={styles.wrap}>
      <View style={styles.nav}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={s.previousMonth}
          accessibilityState={{ disabled: !canGoPrev }}
          disabled={!canGoPrev}
          onPress={() => onMonthChange(prevMonthStart(first))}
          style={[styles.arrow, !canGoPrev && styles.dim]}
        >
          <ChevronLeftIcon size={22} color={color.accent} />
        </Pressable>
        <Text style={[text.rowPrimary, text.numeric]}>{formatMonthTitle(first)}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={s.nextMonth}
          accessibilityState={{ disabled: !canGoNext }}
          disabled={!canGoNext}
          onPress={() => onMonthChange(next)}
          style={[styles.arrow, !canGoNext && styles.dim]}
        >
          <ChevronRightIcon size={22} color={color.accent} />
        </Pressable>
      </View>
      <View style={styles.row} aria-hidden>
        {s.weekdays.map((w) => (
          <Text key={w} style={[text.caption, styles.weekday]}>
            {w}
          </Text>
        ))}
      </View>
      {rows.map((row, r) => (
        <View key={r} style={styles.row}>
          {row.map((day, c) => {
            if (day === null) return <View key={c} style={styles.cell} />;
            const disabled = outOfRange(day);
            const active = day === selected;
            const isToday = day === today;
            return (
              <Pressable
                key={day}
                accessibilityRole="button"
                accessibilityLabel={`${formatDayShort(day)}${isToday ? `, ${s.today}` : ''}`}
                accessibilityState={{ selected: active, disabled }}
                disabled={disabled}
                onPress={() => onSelect(day)}
                style={[
                  styles.cell,
                  styles.day,
                  isToday && styles.today,
                  disabled && styles.dayDisabled,
                  active && styles.active,
                ]}
              >
                <Text
                  style={[
                    text.body,
                    text.numeric,
                    disabled && styles.disabledText,
                    active && styles.activeText,
                  ]}
                >
                  {Number(day.slice(8))}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing[1] },
  nav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  arrow: { width: minTouch, height: minTouch, alignItems: 'center', justifyContent: 'center' },
  dim: { opacity: 0.35 },
  row: { flexDirection: 'row' },
  weekday: { flex: 1, textAlign: 'center' },
  cell: { flex: 1, height: minTouch },
  day: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.inner,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  today: { borderColor: color.accent },
  dayDisabled: { backgroundColor: color.disabledBg },
  active: { backgroundColor: color.ink },
  disabledText: { color: color.disabledFg },
  activeText: { color: color.white },
});
