import type { LocalDate } from '@shotbook/shared';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { formatDayShort, weekDays, weekdayShort } from '@/lib/datetime';
import { customerStrings } from './customer-strings';
import { ChevronLeftIcon, ChevronRightIcon } from './icons';
import { color, minTouch, radius, spacing, text } from './tokens';

/** Chấm trạng thái dưới số ngày: khoá `color.status.*`, hoặc `awaitingDeposit` = "Chờ bạn xác nhận cọc" (`warm.label`). */
export type WeekDot = keyof typeof color.status | 'awaitingDeposit';

const MAX_DOTS = 3;
const DOT = 6;

function dotColor(dot: WeekDot): string {
  return dot === 'awaitingDeposit' ? color.warm.label : color.status[dot].fg;
}

/** "14 – 20/12" (cùng tháng) hoặc "28/12 – 03/01". */
export function weekRangeLabel(monday: LocalDate): string {
  const days = weekDays(monday);
  const first = days[0] ?? monday;
  const last = days[6] ?? monday;
  const [, fm, fd] = first.split('-');
  const [, lm, ld] = last.split('-');
  return fm === lm ? `${fd} – ${ld}/${lm}` : `${fd}/${fm} – ${ld}/${lm}`;
}

type Props = {
  /** Thứ Hai của tuần đang xem (`startOfWeek`). */
  monday: LocalDate;
  today: LocalDate;
  selected?: LocalDate | undefined;
  onSelect: (day: LocalDate) => void;
  onPreviousWeek: () => void;
  onNextWeek: () => void;
  /** Chấm trạng thái của ngày (theo thứ tự hiển thị); hiện tối đa 3. */
  dotsOf?: (day: LocalDate) => readonly WeekDot[];
  isDayOff?: (day: LocalDate) => boolean;
};

/** Dải 7 ngày không cuộn của lịch tuần phía thợ (docs/20 §2.37). Hôm nay = viền accent 1.5; chọn = ink; nghỉ = nhãn "Nghỉ". */
export function WeekStrip({
  monday,
  today,
  selected,
  onSelect,
  onPreviousWeek,
  onNextWeek,
  dotsOf,
  isDayOff,
}: Props) {
  const s = customerStrings.weekStrip;
  return (
    <View style={styles.wrap}>
      <View style={styles.nav}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={s.previousWeek}
          onPress={onPreviousWeek}
          style={styles.arrow}
        >
          <ChevronLeftIcon size={22} color={color.accent} />
        </Pressable>
        <Text style={[text.rowPrimary, text.numeric]}>{weekRangeLabel(monday)}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={s.nextWeek}
          onPress={onNextWeek}
          style={styles.arrow}
        >
          <ChevronRightIcon size={22} color={color.accent} />
        </Pressable>
      </View>
      <View accessibilityRole="radiogroup" style={styles.days}>
        {weekDays(monday).map((day) => {
          const active = day === selected;
          const isToday = day === today;
          const off = isDayOff?.(day) ?? false;
          const dots = dotsOf?.(day) ?? [];
          const label = [
            formatDayShort(day),
            isToday ? s.today : null,
            off ? s.dayOff.toLowerCase() : null,
            dots.length > 0 ? s.events(dots.length) : null,
          ]
            .filter(Boolean)
            .join(', ');
          return (
            <Pressable
              key={day}
              accessibilityRole="radio"
              accessibilityState={{ selected: active }}
              accessibilityLabel={label}
              onPress={() => onSelect(day)}
              style={[
                styles.cell,
                off && !active && styles.cellOff,
                isToday && styles.cellToday,
                active && styles.cellActive,
              ]}
            >
              <Text
                style={[styles.wd, off && !active && styles.offText, active && styles.activeText]}
              >
                {off && !active ? s.dayOff : weekdayShort(day)}
              </Text>
              <Text
                style={[styles.date, off && !active && styles.offText, active && styles.activeText]}
              >
                {day.slice(8)}
              </Text>
              <View style={styles.dots}>
                {dots.slice(0, MAX_DOTS).map((dot, i) => (
                  <View
                    key={i}
                    style={[styles.dot, { backgroundColor: active ? color.white : dotColor(dot) }]}
                  />
                ))}
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing[2] },
  nav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  arrow: { width: minTouch, height: minTouch, alignItems: 'center', justifyContent: 'center' },
  days: { flexDirection: 'row', gap: spacing[1] },
  cell: {
    flex: 1,
    minHeight: 72,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    borderRadius: radius.day,
    borderWidth: 1.5,
    borderColor: 'transparent',
    backgroundColor: color.secondary,
  },
  cellOff: { backgroundColor: color.disabledBg },
  cellToday: { borderColor: color.accent },
  cellActive: { backgroundColor: color.ink },
  wd: { ...text.caption, ...text.numeric },
  date: { ...text.cardTitle, ...text.numeric },
  offText: { color: color.disabledFg },
  activeText: { color: color.white },
  dots: { flexDirection: 'row', gap: 2, height: DOT },
  dot: { width: DOT, height: DOT, borderRadius: DOT / 2 },
});
