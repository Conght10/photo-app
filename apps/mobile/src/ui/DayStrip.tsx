import type { LocalDate } from '@shotbook/shared';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { formatDayShort, weekdayShort } from '@/lib/datetime';
import { commonStrings } from './strings';
import { color, radius, text } from './tokens';

/**
 * Dải ngày cuộn ngang (thứ + ngày). Chọn = ink/trắng; chưa chọn = xám lá (`color.secondary`); ngày mờ = nền xám nhạt, số gạch ngang.
 * Nhãn phân biệt lý do: ngày nghỉ của thợ → "Nghỉ", đã kín giờ → "Kín". Ngày mờ vẫn chọn được
 * (thợ có thể tạo lịch ngoài giờ; form tự cảnh báo ngoài giờ/trùng lịch).
 */
export function DayStrip({
  days,
  selected,
  onSelect,
  isDayOff,
  isFull,
  a11yLabel,
}: {
  days: readonly LocalDate[];
  /** Ngày đang chọn; `null` = chưa chọn (không ô nào được tô). */
  selected: LocalDate | null;
  onSelect: (day: LocalDate) => void;
  /** Ngày nghỉ của thợ (hiện nhãn "Nghỉ"). */
  isDayOff?: (day: LocalDate) => boolean;
  /** Ngày làm việc nhưng hết giờ trống (hiện nhãn "Kín"). Ngày nghỉ ưu tiên hơn. */
  isFull?: (day: LocalDate) => boolean;
  a11yLabel: (dayLabel: string) => string;
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
      accessibilityRole="radiogroup"
    >
      {days.map((day) => {
        const active = day === selected;
        const off = isDayOff?.(day) ?? false;
        const dimLabel = off
          ? commonStrings.dayOff
          : isFull?.(day)
            ? commonStrings.dayFull
            : null;
        const dim = !active && dimLabel !== null;
        return (
          <Pressable
            key={day}
            accessibilityRole="radio"
            accessibilityState={{ selected: active }}
            accessibilityLabel={a11yLabel(formatDayShort(day))}
            onPress={() => onSelect(day)}
            style={[styles.cell, dim && styles.cellDim, active && styles.active]}
          >
            <Text style={[styles.wd, dim && styles.dimText, active && styles.activeText]}>
              {dim ? dimLabel : weekdayShort(day)}
            </Text>
            <Text
              style={[
                styles.date,
                dim && styles.dimText,
                dim && styles.strike,
                active && styles.activeText,
              ]}
            >
              {day.slice(8)}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { gap: 6 },
  cell: {
    width: 56,
    height: 60,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    borderRadius: radius.day,
    backgroundColor: color.secondary,
  },
  cellDim: { backgroundColor: color.disabledBg },
  active: { backgroundColor: color.ink },
  wd: { ...text.caption, ...text.numeric, color: color.neutral[600] },
  date: {
    ...text.cardTitle,
    ...text.numeric,
    fontWeight: text.cardTitle.fontWeight,
  },
  dimText: { color: color.disabledFg },
  strike: { textDecorationLine: 'line-through' },
  activeText: { color: color.white },
});
