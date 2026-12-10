import type { LocalDate } from '@shotbook/shared';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { formatDayShort, weekdayShort } from '@/lib/datetime';
import { color, fontSize, fonts, minTouch, radius, spacing } from './tokens';

/** Dải ngày cuộn ngang (thứ + ngày) — chọn ngày nhanh bằng một chạm. Ngày nghỉ làm mờ nhưng vẫn chọn được. */
export function DayStrip({
  days,
  selected,
  onSelect,
  isDimmed,
  a11yLabel,
}: {
  days: readonly LocalDate[];
  selected: LocalDate;
  onSelect: (day: LocalDate) => void;
  isDimmed?: (day: LocalDate) => boolean;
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
        const dim = !active && (isDimmed?.(day) ?? false);
        return (
          <Pressable
            key={day}
            accessibilityRole="radio"
            accessibilityState={{ selected: active }}
            accessibilityLabel={a11yLabel(formatDayShort(day))}
            onPress={() => onSelect(day)}
            style={[styles.cell, active && styles.active]}
          >
            <Text style={[styles.wd, dim && styles.dim, active && styles.activeText]}>
              {weekdayShort(day)}
            </Text>
            <Text style={[styles.date, dim && styles.dim, active && styles.activeText]}>
              {day.slice(8)}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { gap: spacing[2], paddingVertical: spacing[1] },
  cell: {
    width: 52,
    minHeight: minTouch + 12,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: color.neutral[200],
    backgroundColor: color.surface,
  },
  active: { backgroundColor: color.primary, borderColor: color.primary },
  wd: { ...fonts.medium, fontSize: fontSize.xs, color: color.neutral[600] },
  date: {
    ...fonts.semibold,
    fontSize: fontSize.lg,
    color: color.neutral[900],
    fontVariant: ['tabular-nums'],
  },
  dim: { color: color.neutral[400] },
  activeText: { color: color.white },
});
