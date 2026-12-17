import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ownerStore, useAvailability, useStoreStatus, useTimeOffDays } from '@/data/store';
import type { AvailabilityRule } from '@/data/types';
import { Banner } from '@/ui/Banner';
import { BottomBar } from '@/ui/BottomBar';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { EmptyState, ErrorState, Skeleton } from '@/ui/QueryView';
import { Screen } from '@/ui/Screen';
import { Body, SectionHeader, Strong } from '@/ui/Text';
import { TextField } from '@/ui/TextField';
import { commonStrings } from '@/ui/strings';
import { color, fonts, minTouch, radius, spacing, text } from '@/ui/tokens';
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

const header = { back: true, eyebrow: commonStrings.tabs.settings, title: s.availabilityTitle, titleLong: true } as const;

export function OwnerAvailabilityScreen() {
  const status = useStoreStatus();
  const availability = useAvailability();
  const daysOff = useTimeOffDays();
  const [rules, setRules] = useState<AvailabilityRule[]>([]);
  const [month, setMonth] = useState(() =>
    monthDate(todayParts[0] ?? 2026, (todayParts[1] ?? 1) - 1),
  );
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => setRules(availability.map((r) => ({ ...r }))), [availability]);
  const validation = validateAvailability(rules);

  const save = async () => {
    if (validation) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    const result = await ownerStore.setAvailability(rules);
    setSaving(false);
    if (result.ok) setNotice(s.availabilitySaved);
    else setError(s.availabilitySaveError);
  };
  const toggleDay = async (day: string) => {
    setError(null);
    setNotice(null);
    const result = await ownerStore.setDayOff(day, !daysOff.has(day));
    if (result.ok) setNotice(s.daySaved);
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
  return (
    <Screen
      {...header}
      bottomBar={
        <BottomBar>
          <Button
            size="lg"
            label={s.saveAvailability}
            onPress={() => void save()}
            disabled={!!validation}
            loading={saving}
          />
        </BottomBar>
      }
    >
      {notice ? <Banner tone="info" text={notice} /> : null}
      {error ? <Banner tone="danger" text={error} /> : null}
      {s.weekday.map((name, weekday) => (
        <WeekdayCard
          key={weekday}
          weekday={weekday}
          name={name}
          rules={rules}
          onChange={setRules}
        />
      ))}
      {validation ? <Banner tone="danger" text={validation} /> : null}
      <DaysOffCalendar month={month} setMonth={setMonth} daysOff={daysOff} onToggle={toggleDay} />
    </Screen>
  );
}

function WeekdayCard({
  weekday,
  name,
  rules,
  onChange,
}: {
  weekday: number;
  name: string;
  rules: AvailabilityRule[];
  onChange: (rules: AvailabilityRule[]) => void;
}) {
  const ranges = rules.filter((rule) => rule.weekday === weekday);
  const replace = (index: number, field: 'start' | 'end', value: string) => {
    onChange([
      ...rules.filter((rule) => rule.weekday !== weekday),
      ...ranges.map((r, i) => (i === index ? { ...r, [field]: value } : r)),
    ]);
  };
  return (
    <Card>
      <Strong>{name}</Strong>
      {ranges.length === 0 ? (
        <Body muted>{s.noRanges}</Body>
      ) : (
        ranges.map((range, index) => (
          <View style={styles.range} key={`${weekday}-${index}`}>
            <View style={styles.time}>
              <TextField
                label={s.start}
                value={range.start}
                onChangeText={(v) => replace(index, 'start', v)}
                placeholder={s.startPlaceholder}
                maxLength={5}
              />
            </View>
            <View style={styles.time}>
              <TextField
                label={s.end}
                value={range.end}
                onChangeText={(v) => replace(index, 'end', v)}
                placeholder={s.endPlaceholder}
                maxLength={5}
              />
            </View>
            <Button
              label={s.removeRange}
              variant="dangerText"
              compact
              accessibilityLabel={`${s.removeRange} ${name}`}
              onPress={() => onChange(rules.filter((r) => r !== range))}
            />
          </View>
        ))
      )}
      <Button
        label={s.addRange}
        variant="secondary"
        compact
        onPress={() => onChange([...rules, { weekday, start: '09:00', end: '18:00' }])}
      />
    </Card>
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
  const count = new Date(Date.UTC(year, index + 1, 0)).getUTCDate();
  const firstWeekday = new Date(Date.UTC(year, index, 1)).getUTCDay();
  return (
    <View style={styles.daysOff}>
      <SectionHeader>{`${s.daysOff} · ${s.monthNames[index]} ${year}`}</SectionHeader>
      <Card>
        <View style={styles.monthNav}>
          <Button
            label={s.previousMonth}
            compact
            variant="secondary"
            onPress={() => setMonth(monthDate(year, index - 1))}
          />
          <Button
            label={s.nextMonth}
            compact
            variant="secondary"
            onPress={() => setMonth(monthDate(year, index + 1))}
          />
        </View>
        <View style={styles.grid}>
          {Array.from({ length: firstWeekday }, (_, i) => (
            <View key={`blank-${i}`} style={styles.day} />
          ))}
          {Array.from({ length: count }, (_, i) => {
            const day = `${year}-${String(index + 1).padStart(2, '0')}-${String(i + 1).padStart(2, '0')}`;
            const off = daysOff.has(day);
            return (
              <Pressable
                key={day}
                accessibilityRole="button"
                accessibilityLabel={`${day} · ${off ? s.dayOff : s.workingDay}`}
                accessibilityState={{ selected: off }}
                onPress={() => onToggle(day)}
                style={styles.day}
              >
                <View style={[styles.dayInner, off && styles.dayOff]}>
                  <Text style={[styles.dayText, off && styles.dayOffText]}>{String(i + 1)}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>
        {daysOff.size ? <Body muted>{s.dayOffCount(daysOff.size)}</Body> : <EmptyState text={s.workingDay} />}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  range: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing[2] },
  time: { flex: 1 },
  daysOff: { gap: spacing[2] },
  monthNav: { flexDirection: 'row', justifyContent: 'space-between' },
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
  dayText: { ...text.numeric, ...fonts.semibold, fontSize: 15, color: color.neutral[900] },
  dayOffText: { color: color.white },
});
