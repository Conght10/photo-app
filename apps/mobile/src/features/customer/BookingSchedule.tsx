import { addDays, type LocalDate } from '@shotbook/shared';
import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { SlotsResult } from '@/data/customer-types';
import { formatMonthTitle, formatTime } from '@/lib/datetime';
import { Button } from '@/ui/Button';
import { DayStrip } from '@/ui/DayStrip';
import { TimeSlotGrid } from '@/ui/TimeSlotGrid';
import { color, spacing, text } from '@/ui/tokens';
import { customerScreenStrings } from './strings';

const s = customerScreenStrings.booking;
export const DAYS_SHOWN = 14;

/** Ngày + giờ của K3 (#3, #4). Nhóm giờ Sáng/Chiều/Tối do `TimeSlotGrid` lo. */
export function BookingSchedule({
  from,
  slots,
  date,
  startsAt,
  timeZone,
  onDate,
  onTime,
  onNextRange,
}: {
  from: LocalDate;
  slots: SlotsResult;
  date: LocalDate | null;
  startsAt: string | null;
  timeZone: string;
  onDate: (d: LocalDate) => void;
  onTime: (iso: string) => void;
  onNextRange: () => void;
}) {
  const days = useMemo(
    () => Array.from({ length: DAYS_SHOWN }, (_, i) => addDays(from, i)),
    [from],
  );
  const hasAny = days.some((d) => (slots.slots[d]?.length ?? 0) > 0);
  const selected = date ?? days.find((d) => (slots.slots[d]?.length ?? 0) > 0) ?? days[0] ?? from;
  const today = slots.slots[selected] ?? [];
  const byLabel = new Map(today.map((iso) => [formatTime(iso, timeZone), iso]));

  return (
    <>
      <View style={styles.row}>
        <Text style={text.cardTitle}>{s.pickDay}</Text>
        <Text style={[text.secondary, styles.muted]}>{formatMonthTitle(selected)}</Text>
      </View>
      <DayStrip
        days={days}
        selected={selected}
        onSelect={onDate}
        isDayOff={(d) => (slots.daysOff ?? []).includes(d)}
        isFull={(d) => (slots.slots[d]?.length ?? 0) === 0}
        a11yLabel={s.dayA11y}
      />
      <Text style={text.cardTitle}>{s.pickTime}</Text>
      {hasAny ? (
        <>
          <TimeSlotGrid
            label={s.timeLabel}
            slots={[...byLabel.keys()].map((time) => ({ time }))}
            value={startsAt ? formatTime(startsAt, timeZone) : null}
            onChange={(time) => {
              const iso = byLabel.get(time);
              if (iso) onTime(iso);
            }}
          />
          <Text style={[text.caption, styles.muted]}>{s.timeZone}</Text>
        </>
      ) : (
        <View style={styles.none}>
          <Text style={[text.secondary, styles.muted]}>{s.noSlots}</Text>
          <Button variant="secondary" compact label={s.nextDays} onPress={onNextRange} />
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  muted: { color: color.neutral[600] },
  none: { gap: spacing[3], alignItems: 'flex-start' },
});
