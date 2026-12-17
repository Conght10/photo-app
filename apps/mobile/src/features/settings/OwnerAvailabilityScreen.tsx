import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { ownerStore, useAvailability, useStoreStatus, useTimeOffDays } from '@/data/store';
import type { AvailabilityRule } from '@/data/types';
import { formatMonthTitle, weekdayLong } from '@/lib/datetime';
import { Banner } from '@/ui/Banner';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { ChevronLeftIcon, ChevronRightIcon } from '@/ui/icons';
import { ListGroup } from '@/ui/ListRow';
import { EmptyState, ErrorState, Skeleton } from '@/ui/QueryView';
import { Screen } from '@/ui/Screen';
import { Sheet } from '@/ui/Sheet';
import { SectionHeader } from '@/ui/Text';
import { TextField } from '@/ui/TextField';
import { useToast } from '@/ui/Toast';
import { commonStrings } from '@/ui/strings';
import { color, minTouch, radius, spacing, text } from '@/ui/tokens';
import type { LocalDate } from '@shotbook/shared';
import { ownerSettingsStrings as s } from './owner-strings';
import { validateAvailability } from './owner-validation';

const zone = 'Asia/Ho_Chi_Minh';
const localDate = (date: Date) =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
const monthDate = (year: number, month: number) => new Date(Date.UTC(year, month, 1));
const todayParts = localDate(new Date()).split('-').map(Number);
const DEFAULT_RANGE = { start: '09:00', end: '18:00' } as const;
// Hiển thị Thứ 2 → Chủ nhật; chỉ số vẫn là weekday gốc (0 = Chủ nhật) để dữ liệu không đổi.
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;

const header = { back: true, eyebrow: commonStrings.tabs.settings, title: s.availabilityTitle } as const;

const sortRanges = (ranges: AvailabilityRule[]) =>
  [...ranges].sort((a, b) => a.start.localeCompare(b.start));
const summary = (ranges: AvailabilityRule[]) =>
  ranges.length === 0 ? s.noRanges : sortRanges(ranges).map((r) => `${r.start}–${r.end}`).join(', ');

/**
 * Lưu: mọi thay đổi (bật/tắt thứ, sửa giờ, đặt ngày nghỉ) được lưu NGAY khi bấm, báo bằng Toast.
 * Không còn nút "Lưu giờ rảnh" ở đáy để tránh hiểu nhầm nút chỉ áp dụng cho một phần màn.
 */
export function OwnerAvailabilityScreen() {
  const status = useStoreStatus();
  const availability = useAvailability();
  const daysOff = useTimeOffDays();
  const toast = useToast();
  const [rules, setRules] = useState<AvailabilityRule[]>([]);
  const [month, setMonth] = useState(() =>
    monthDate(todayParts[0] ?? 2026, (todayParts[1] ?? 1) - 1),
  );
  const [error, setError] = useState<string | null>(null);
  const [editingDay, setEditingDay] = useState<number | null>(null);
  const [draft, setDraft] = useState<AvailabilityRule[]>([]);
  useEffect(() => setRules(availability.map((r) => ({ ...r }))), [availability]);

  const persist = async (next: AvailabilityRule[]): Promise<boolean> => {
    setError(null);
    setRules(next);
    const result = await ownerStore.setAvailability(next);
    if (result.ok) {
      toast.show(s.availabilitySaved);
      return true;
    }
    setRules(availability.map((r) => ({ ...r })));
    setError(s.availabilitySaveError);
    return false;
  };
  const toggleWeekday = (weekday: number, on: boolean) => {
    const others = rules.filter((r) => r.weekday !== weekday);
    void persist(on ? [...others, { weekday, ...DEFAULT_RANGE }] : others);
  };
  const openDay = (weekday: number) => {
    setDraft(sortRanges(rules.filter((r) => r.weekday === weekday)).map((r) => ({ ...r })));
    setEditingDay(weekday);
  };
  const draftError =
    editingDay === null
      ? null
      : validateAvailability([...rules.filter((r) => r.weekday !== editingDay), ...draft]);
  const finishDay = async () => {
    if (editingDay === null || draftError) return;
    const ok = await persist([...rules.filter((r) => r.weekday !== editingDay), ...draft]);
    if (ok) setEditingDay(null);
  };
  const toggleDay = async (day: string) => {
    setError(null);
    const result = await ownerStore.setDayOff(day, !daysOff.has(day));
    if (result.ok) toast.show(s.daySaved);
    else setError(s.dayError);
  };

  if (status === 'loading' || status === 'idle') {
    return (
      <Screen {...header}>
        <Skeleton />
      </Screen>
    );
  }
  if (status === 'error' || status === 'noProfile') {
    return (
      <Screen {...header}>
        <ErrorState onRetry={() => void ownerStore.refresh()} />
      </Screen>
    );
  }
  const dayName = editingDay === null ? '' : (s.weekday[editingDay] ?? '');
  return (
    <Screen {...header}>
      {error ? <Banner tone="danger" text={error} /> : null}
      <ListGroup title={s.weeklyGroup}>
        {WEEK_ORDER.map((weekday) => {
          const ranges = rules.filter((r) => r.weekday === weekday);
          return (
            <DayRow
              key={weekday}
              name={s.weekday[weekday] ?? ''}
              hours={summary(ranges)}
              on={ranges.length > 0}
              onOpen={() => openDay(weekday)}
              onToggle={(on) => toggleWeekday(weekday, on)}
            />
          );
        })}
      </ListGroup>
      <DaysOffCalendar month={month} setMonth={setMonth} daysOff={daysOff} onToggle={toggleDay} />
      <Sheet visible={editingDay !== null} title={dayName} onClose={() => setEditingDay(null)}>
        <View style={styles.sheetBody}>
          {draft.length === 0 ? <Text style={styles.muted}>{s.noRanges}</Text> : null}
          {draft.map((range, index) => (
            <View style={styles.range} key={index}>
              <View style={styles.time}>
                <TextField
                  label={s.start}
                  value={range.start}
                  onChangeText={(v) =>
                    setDraft(draft.map((r, i) => (i === index ? { ...r, start: v } : r)))
                  }
                  placeholder={DEFAULT_RANGE.start}
                  keyboardType="numbers-and-punctuation"
                  numeric
                  maxLength={5}
                />
              </View>
              <View style={styles.time}>
                <TextField
                  label={s.end}
                  value={range.end}
                  onChangeText={(v) =>
                    setDraft(draft.map((r, i) => (i === index ? { ...r, end: v } : r)))
                  }
                  placeholder={DEFAULT_RANGE.end}
                  keyboardType="numbers-and-punctuation"
                  numeric
                  maxLength={5}
                />
              </View>
              <Button
                label={s.removeRange}
                variant="dangerText"
                compact
                accessibilityLabel={s.removeRangeA11y(dayName)}
                onPress={() => setDraft(draft.filter((_, i) => i !== index))}
              />
            </View>
          ))}
          <Button
            label={s.addRange}
            variant="secondary"
            compact
            onPress={() =>
              setDraft([...draft, { weekday: editingDay ?? 0, ...DEFAULT_RANGE }])
            }
          />
          {draftError ? <Banner tone="danger" text={draftError} /> : null}
          <Button
            size="lg"
            label={s.done}
            disabled={!!draftError}
            onPress={() => void finishDay()}
          />
        </View>
      </Sheet>
    </Screen>
  );
}

function DayRow({
  name,
  hours,
  on,
  onOpen,
  onToggle,
}: {
  name: string;
  hours: string;
  on: boolean;
  onOpen: () => void;
  onToggle: (on: boolean) => void;
}) {
  return (
    <View style={styles.dayRow}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${name}, ${hours}`}
        onPress={onOpen}
        style={styles.dayTexts}
      >
        <Text style={text.rowPrimary}>{name}</Text>
        <Text style={[text.secondary, text.numeric]}>{hours}</Text>
      </Pressable>
      <Switch
        value={on}
        onValueChange={onToggle}
        accessibilityLabel={name}
        trackColor={{ false: color.divider, true: color.ink }}
        thumbColor={color.white}
      />
    </View>
  );
}

function DaysOffCalendar({
  month,
  setMonth,
  daysOff,
  onToggle,
}: {
  month: Date;
  setMonth: (date: Date) => void;
  daysOff: Set<string>;
  onToggle: (day: string) => void;
}) {
  const year = month.getUTCFullYear();
  const index = month.getUTCMonth();
  const prefix = `${year}-${String(index + 1).padStart(2, '0')}`;
  const count = new Date(Date.UTC(year, index + 1, 0)).getUTCDate();
  const firstWeekday = new Date(Date.UTC(year, index, 1)).getUTCDay();
  const offThisMonth = [...daysOff].filter((d) => d.startsWith(prefix)).length;
  return (
    <View style={styles.daysOff}>
      <SectionHeader>{s.daysOff}</SectionHeader>
      <Card>
        <View style={styles.monthNav}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={s.previousMonth}
            onPress={() => setMonth(monthDate(year, index - 1))}
            style={styles.arrow}
          >
            <ChevronLeftIcon size={20} color={color.ink} />
          </Pressable>
          <Text accessibilityRole="header" style={text.cardTitle}>
            {formatMonthTitle(`${prefix}-01` as LocalDate)}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={s.nextMonth}
            onPress={() => setMonth(monthDate(year, index + 1))}
            style={styles.arrow}
          >
            <ChevronRightIcon size={20} color={color.ink} />
          </Pressable>
        </View>
        <View style={styles.grid}>
          {Array.from({ length: firstWeekday }, (_, i) => (
            <View key={`blank-${i}`} style={styles.day} />
          ))}
          {Array.from({ length: count }, (_, i) => {
            const day = `${prefix}-${String(i + 1).padStart(2, '0')}`;
            const off = daysOff.has(day);
            const label = `${weekdayLong(day as LocalDate)} ${i + 1}/${index + 1}`;
            return (
              <Pressable
                key={day}
                accessibilityRole="button"
                accessibilityLabel={s.dayLabel(label, off)}
                accessibilityState={{ selected: off }}
                onPress={() => onToggle(day)}
                style={styles.day}
              >
                <View style={[styles.dayInner, off && styles.dayOff]}>
                  <Text style={[text.body, text.numeric, off && styles.dayOffText]}>
                    {String(i + 1)}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
        {daysOff.size === 0 ? (
          <EmptyState text={s.noDaysOff} />
        ) : (
          <Text style={text.secondary}>{s.dayOffCount(offThisMonth)}</Text>
        )}
        <Text style={text.caption}>{s.daysOffNote}</Text>
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  dayRow: {
    minHeight: minTouch + 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    paddingHorizontal: spacing[3],
  },
  dayTexts: { flex: 1, gap: 2, justifyContent: 'center', minHeight: minTouch },
  sheetBody: { gap: spacing[3], paddingVertical: spacing[2] },
  muted: { ...text.secondary },
  range: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing[2] },
  time: { flex: 1 },
  daysOff: { gap: spacing[2] },
  monthNav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  arrow: { width: minTouch, height: minTouch, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  day: { width: '14.285%', minHeight: minTouch, alignItems: 'center', justifyContent: 'center' },
  dayInner: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayOff: { backgroundColor: color.ink },
  dayOffText: { color: color.white },
});
