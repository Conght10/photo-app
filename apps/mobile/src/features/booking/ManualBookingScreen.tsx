// UI: M7 — docs/19 J6: nhanh nhưng không được trùng lịch (BF-06).
import {
  addDays,
  computeDepositVnd,
  epochToLocalDate,
  formatVnd,
  parseTimeOfDay,
  weekdayOf,
  zonedToEpoch,
  type LocalDate,
} from '@shotbook/shared';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { DEFAULT_TZ, formatDayShort, formatDuration, formatTimeRange } from '@/lib/datetime';
import { mockAvailability, mockClients, mockPackages, mockTimeOffDays } from '@/mocks/data';
import { mockStore, useBookings } from '@/mocks/store';
import { Banner } from '@/ui/Banner';
import { Button } from '@/ui/Button';
import { Choice } from '@/ui/Choice';
import { DayStrip } from '@/ui/DayStrip';
import { Screen } from '@/ui/Screen';
import { Body, ErrorText, SectionHeader } from '@/ui/Text';
import { TextField } from '@/ui/TextField';
import { color, fontSize, fonts } from '@/ui/tokens';
import { ClientPicker } from './ClientPicker';
import {
  freeStartTimes,
  isWithinAvailability,
  validateManualBooking,
  type ExistingBooking,
  type FieldErrors,
  type ManualBookingValues,
} from './manual-booking-form';
import { bookingStrings as s } from './strings';

const DAYS_AHEAD = 30;
const OTHER_TIME = 'other';
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const WORKING_WEEKDAYS = new Set(mockAvailability.map((r) => r.weekday));
const NO_BOOKINGS: never[] = [];
const groupVnd = (n: number) => new Intl.NumberFormat('vi-VN').format(n);
const withoutTimeError = (e: FieldErrors): FieldErrors => {
  const next = { ...e };
  delete next.time;
  return next;
};

function firstDayWithFreeTime(
  today: LocalDate,
  durationMin: number,
  existing: readonly ExistingBooking[],
  nowMs: number,
): LocalDate {
  for (let i = 0; i < DAYS_AHEAD; i++) {
    const day = addDays(today, i);
    if (freeStartTimes(day, durationMin, mockAvailability, existing, nowMs).length > 0) return day;
  }
  return today;
}

export function ManualBookingScreen({ nowMs = Date.now() }: { nowMs?: number }) {
  const today = epochToLocalDate(nowMs, DEFAULT_TZ);
  const bookingsState = useBookings();
  const existing = bookingsState.status === 'success' ? bookingsState.data : NO_BOOKINGS;
  const [values, setValues] = useState<ManualBookingValues>(() => ({
    client: null,
    packageId: mockPackages[0]?.id ?? null,
    customName: '',
    customPrice: '',
    // Tối muộn hôm nay đã hết giờ → mở sẵn ngày gần nhất còn giờ trống (bớt một chạm).
    date: firstDayWithFreeTime(today, mockPackages[0]?.durationMin ?? 60, existing, nowMs),
    time: '',
    depositState: 'none',
    depositReceived: '',
  }));
  const [customTime, setCustomTime] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const set = (patch: Partial<ManualBookingValues>) => setValues((v) => ({ ...v, ...patch }));

  const days = useMemo(
    () => Array.from({ length: DAYS_AHEAD }, (_, i) => addDays(today, i)),
    [today],
  );
  const selectedPkg = mockPackages.find((p) => p.id === values.packageId);
  const durationMin = selectedPkg?.durationMin ?? 60;
  const free = useMemo(
    () => freeStartTimes(values.date, durationMin, mockAvailability, existing, nowMs),
    [values.date, durationMin, existing, nowMs],
  );
  const outsideHours =
    customTime && !isWithinAvailability(values.date, values.time, durationMin, mockAvailability);
  const isDayOff = (d: LocalDate) => mockTimeOffDays.has(d) || !WORKING_WEEKDAYS.has(weekdayOf(d));

  const pickDate = (date: LocalDate) => {
    // Đổi ngày thì giờ đã chọn không còn chắc trống → chọn lại (trừ khi đang nhập tay).
    set(customTime ? { date } : { date, time: '' });
    setErrors(withoutTimeError);
  };

  const pickDeposit = (depositState: ManualBookingValues['depositState']) => {
    const prefill =
      depositState === 'paid' && !values.depositReceived && selectedPkg
        ? groupVnd(computeDepositVnd(selectedPkg.priceVnd, selectedPkg.depositPercent))
        : values.depositReceived;
    set({ depositState, depositReceived: prefill });
  };

  const summary = (() => {
    if (!values.client || !TIME_RE.test(values.time)) return null;
    const name = values.packageId === 'custom' ? values.customName.trim() : selectedPkg?.name;
    if (!name) return null;
    const start = zonedToEpoch(values.date, parseTimeOfDay(values.time), DEFAULT_TZ);
    const range = formatTimeRange(
      new Date(start).toISOString(),
      new Date(start + durationMin * 60_000).toISOString(),
    );
    return s.summary(formatDayShort(values.date), range, name);
  })();

  const save = () => {
    const result = validateManualBooking(values, mockPackages, existing);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    const d = result.draft;
    const id = `m${Date.now().toString(36)}`.slice(0, 8);
    const client =
      d.client.kind === 'new'
        ? { id, name: d.client.name, phone: d.client.phone }
        : mockClients.find((c) => d.client.kind === 'existing' && c.id === d.client.id);
    if (!client) return;
    mockStore.addBooking({
      id,
      clientId: client.id,
      clientName: client.name,
      clientPhone: client.phone,
      packageName: d.packageName,
      startsAt: d.startsAt,
      endsAt: d.endsAt,
      location: null,
      note: null,
      totalVnd: d.totalVnd,
      depositVnd: d.depositVnd,
      paidVnd: d.paidVnd,
      depositCode: 'SBMANUAL',
      publicToken: `manual${id}`.padEnd(32, '0'),
      status: d.paidVnd > 0 ? 'confirmed' : 'awaiting_deposit',
      holdExpiresAt: null,
      claimedPaidAt: null,
    });
    router.back();
  };

  return (
    <Screen
      footer={
        <>
          <Text style={[styles.summary, !summary && styles.summaryMuted]} numberOfLines={2}>
            {summary ?? s.summaryIncomplete}
          </Text>
          <Button label={s.saveBooking} onPress={save} />
        </>
      }
    >
      <SectionHeader>{s.client}</SectionHeader>
      <ClientPicker
        clients={mockClients}
        value={values.client}
        onChange={(client) => set({ client })}
        error={errors.client}
      />

      <SectionHeader>{s.package}</SectionHeader>
      <Choice
        label={s.package}
        value={values.packageId}
        options={[
          ...mockPackages.map((p) => ({ value: p.id, label: p.name })),
          { value: 'custom', label: s.customPackage },
        ]}
        onChange={(packageId) => {
          set({ packageId, time: customTime ? values.time : '' });
        }}
      />
      {selectedPkg ? (
        <Body muted>
          {s.packageMeta(
            formatVnd(selectedPkg.priceVnd),
            formatDuration(selectedPkg.durationMin),
            formatVnd(computeDepositVnd(selectedPkg.priceVnd, selectedPkg.depositPercent)),
          )}
        </Body>
      ) : null}
      {values.packageId === 'custom' ? (
        <>
          <TextField
            label={s.customName}
            value={values.customName}
            onChangeText={(customName) => set({ customName })}
          />
          <TextField
            label={s.customPrice}
            value={values.customPrice}
            onChangeText={(customPrice) => set({ customPrice })}
            keyboardType="number-pad"
            error={errors.customPrice ?? null}
          />
        </>
      ) : null}
      {errors.package ? <ErrorText>{errors.package}</ErrorText> : null}

      <SectionHeader>{s.dateTime}</SectionHeader>
      <DayStrip
        days={days}
        selected={values.date}
        onSelect={pickDate}
        isDimmed={isDayOff}
        a11yLabel={s.dateA11y}
      />
      {free.length === 0 && !customTime ? <Body muted>{s.noFreeTimes}</Body> : null}
      <Choice
        label={s.freeTimes}
        value={customTime ? OTHER_TIME : values.time || null}
        options={[
          ...free.map((t) => ({ value: t, label: t })),
          { value: OTHER_TIME, label: s.otherTime },
        ]}
        onChange={(t) => {
          setCustomTime(t === OTHER_TIME);
          set({ time: t === OTHER_TIME ? '' : t });
          setErrors(withoutTimeError);
        }}
      />
      {customTime ? (
        <TextField
          label={s.time}
          value={values.time}
          onChangeText={(time) => set({ time })}
          keyboardType="numbers-and-punctuation"
          placeholder={s.timePlaceholder}
          maxLength={5}
          autoFocus
        />
      ) : null}
      {errors.time ? <Banner tone="danger" text={errors.time} /> : null}
      {outsideHours && TIME_RE.test(values.time) ? <Banner text={s.outsideHours} /> : null}

      <SectionHeader>{s.depositState}</SectionHeader>
      <Choice
        label={s.depositState}
        value={values.depositState}
        options={[
          { value: 'none', label: s.depositNone },
          { value: 'paid', label: s.depositPaid },
        ]}
        onChange={pickDeposit}
      />
      {values.depositState === 'paid' ? (
        <TextField
          label={s.depositReceived}
          value={values.depositReceived}
          onChangeText={(depositReceived) => set({ depositReceived })}
          keyboardType="number-pad"
          error={errors.depositReceived ?? null}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  summary: {
    ...fonts.semibold,
    fontSize: fontSize.sm,
    color: color.neutral[900],
    fontVariant: ['tabular-nums'],
  },
  summaryMuted: { ...fonts.regular, color: color.neutral[600] },
});
