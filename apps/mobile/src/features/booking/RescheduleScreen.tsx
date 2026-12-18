// UI: M5 › Dời lịch (T3) — BF-07. Giữ nguyên thời lượng và tiền cọc; server kiểm trùng giờ.
import {
  addDays,
  canReschedule,
  checkReschedule,
  epochToLocalDate,
  parseTimeOfDay,
  zonedToEpoch,
  type LocalDate,
} from '@shotbook/shared';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { DEFAULT_TZ, formatDayShort, formatTimeRange, formatWhen, toLocalDate } from '@/lib/datetime';
import type { OwnerBooking } from '@/lib/booking-model';
import { ownerStore, useAvailability, useBookings, useIsDayOff, useProfile } from '@/data/store';
import { Banner } from '@/ui/Banner';
import { BOTTOM_BAR_SUMMARY_CLEARANCE, BottomBar } from '@/ui/BottomBar';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Choice } from '@/ui/Choice';
import { DayStrip } from '@/ui/DayStrip';
import { EmptyState, QueryView } from '@/ui/QueryView';
import { Screen } from '@/ui/Screen';
import { commonStrings } from '@/ui/strings';
import { Body, SectionHeader } from '@/ui/Text';
import { TextField } from '@/ui/TextField';
import { TimeSlotGrid } from '@/ui/TimeSlotGrid';
import { useToast } from '@/ui/Toast';
import { copyAndOpenZalo } from './contact';
import { freeStartTimes } from './manual-booking-form';
import { rescheduleStrings as s } from './reschedule-strings';
import { bookingStrings } from './strings';

const DAYS_AHEAD = 30;
const OTHER_TIME = 'other';
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const ZALO_TOAST_MS = 8000;

export function RescheduleScreen({ id, nowMs = Date.now() }: { id: string; nowMs?: number }) {
  const query = useBookings();
  if (query.status !== 'success') {
    return (
      <Screen back>
        <QueryView state={query} onRetry={query.retry}>
          {() => null}
        </QueryView>
      </Screen>
    );
  }
  const booking = query.data.find((b) => b.id === id);
  if (!booking || !canReschedule(booking.status)) {
    return (
      <Screen back>
        <EmptyState text={booking ? s.notMovable : bookingStrings.notFound} />
      </Screen>
    );
  }
  return <Reschedule booking={booking} all={query.data} nowMs={nowMs} />;
}

function Reschedule({
  booking,
  all,
  nowMs,
}: {
  booking: OwnerBooking;
  all: readonly OwnerBooking[];
  nowMs: number;
}) {
  const toast = useToast();
  const profile = useProfile();
  const rules = useAvailability();
  const isDayOff = useIsDayOff();
  const today = epochToLocalDate(nowMs, DEFAULT_TZ);
  const durationMin = Math.round((Date.parse(booking.endsAt) - Date.parse(booking.startsAt)) / 60_000);
  const [date, setDate] = useState<LocalDate>(() => toLocalDate(booking.startsAt));
  const [time, setTime] = useState('');
  const [customTime, setCustomTime] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Giờ trống tính không kể chính lịch đang dời (giờ cũ của nó được coi là trống).
  const others = useMemo(() => all.filter((b) => b.id !== booking.id), [all, booking.id]);
  const days = useMemo(() => {
    const list = Array.from({ length: DAYS_AHEAD }, (_, i) => addDays(today, i));
    const current = toLocalDate(booking.startsAt);
    return list.includes(current) || current < today ? list : [...list, current].sort();
  }, [today, booking.startsAt]);
  const free = useMemo(
    () => freeStartTimes(date, durationMin, rules, others, nowMs),
    [date, durationMin, rules, others, nowMs],
  );
  const fullDays = useMemo(
    () =>
      new Set(
        days.filter(
          (d) => !isDayOff(d) && freeStartTimes(d, durationMin, rules, others, nowMs).length === 0,
        ),
      ),
    [days, isDayOff, durationMin, rules, others, nowMs],
  );

  const newStartMs = TIME_RE.test(time)
    ? zonedToEpoch(date, parseTimeOfDay(time), DEFAULT_TZ)
    : null;
  const check = newStartMs === null ? null : checkReschedule(booking, newStartMs, nowMs);
  const checkError =
    check && !check.ok
      ? { UNCHANGED: s.unchanged, PAST: s.past, TOO_FAR: s.tooFar }[check.reason]
      : null;
  const summary =
    check?.ok
      ? s.summary(
          formatDayShort(toLocalDate(check.startsAt)),
          formatTimeRange(check.startsAt, check.endsAt),
          booking.packageName,
        )
      : null;

  const save = async () => {
    if (!check?.ok) {
      if (!checkError) setError(customTime ? bookingStrings.timeInvalid : s.summaryIncomplete);
      return;
    }
    setSaving(true);
    setError(null);
    // RPC owner_reschedule_booking: cùng transaction kiểm trùng (exclusion constraint) + ghi booking_events.
    const r = await ownerStore.rescheduleBooking(booking.id, check.startsAt);
    setSaving(false);
    if (!r.ok) {
      if (r.error !== 'NETWORK') void ownerStore.refresh();
      setError(r.error === 'SLOT_TAKEN' ? s.conflict : commonStrings.repoErrors[r.error]);
      return;
    }
    const whenAbsolute = `${formatDayShort(toLocalDate(check.startsAt))} · ${formatTimeRange(check.startsAt, check.endsAt)}`;
    router.back();
    toast.show(s.saved, {
      actionLabel: s.zaloSuggest,
      onAction: () =>
        void copyAndOpenZalo(
          booking.clientPhone,
          s.zaloMessage(booking.clientName, whenAbsolute, `${profile.appUrl}/b/${booking.publicToken}`),
        ).then(() => toast.show(s.zaloCopied)),
      durationMs: ZALO_TOAST_MS,
    });
  };

  return (
    <Screen
      back
      eyebrow={s.eyebrow}
      title={booking.clientName}
      subtitle={s.current(formatWhen(booking.startsAt, booking.endsAt, { now: nowMs }))}
      bottomBarClearance={BOTTOM_BAR_SUMMARY_CLEARANCE}
      bottomBar={
        <BottomBar summary={summary ?? s.summaryIncomplete} muted={!summary}>
          <Button size="lg" label={s.save} onPress={() => void save()} loading={saving} />
        </BottomBar>
      }
    >
      <Card>
        <SectionHeader>{s.newTime}</SectionHeader>
        <DayStrip
          days={days}
          selected={date}
          onSelect={(d) => {
            setDate(d);
            if (!customTime) setTime('');
            setError(null);
          }}
          isDayOff={isDayOff}
          isFull={(d) => fullDays.has(d)}
          a11yLabel={bookingStrings.dateA11y}
        />
        {free.length === 0 && !customTime ? <Body muted>{bookingStrings.noFreeTimes}</Body> : null}
        <TimeSlotGrid
          label={bookingStrings.freeTimes}
          slots={free.map((t) => ({ time: t }))}
          value={customTime ? null : time || null}
          onChange={(t) => {
            setCustomTime(false);
            setTime(t);
            setError(null);
          }}
        />
        <Choice
          label={bookingStrings.otherTime}
          value={customTime ? OTHER_TIME : null}
          options={[{ value: OTHER_TIME, label: bookingStrings.otherTime }]}
          onChange={() => {
            setCustomTime(!customTime);
            setTime('');
            setError(null);
          }}
        />
        {customTime ? (
          <TextField
            label={bookingStrings.time}
            value={time}
            onChangeText={(t) => {
              setTime(t);
              setError(null);
            }}
            keyboardType="numbers-and-punctuation"
            placeholder={bookingStrings.timePlaceholder}
            maxLength={5}
            autoFocus
          />
        ) : null}
        {checkError ? <Banner tone="danger" text={checkError} /> : null}
        {error ? <Banner tone="danger" text={error} /> : null}
      </Card>
    </Screen>
  );
}
