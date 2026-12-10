// UI: M7 — docs/19 J6: nhanh nhưng không được trùng lịch (BF-06).
import {
  addDays,
  computeDepositVnd,
  epochToLocalDate,
  formatVnd,
  parseTimeOfDay,
  zonedToEpoch,
  type LocalDate,
} from '@shotbook/shared';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { DEFAULT_TZ, formatDayShort, formatDuration, formatTimeRange } from '@/lib/datetime';
import {
  ownerStore,
  useAvailability,
  useBookings,
  useClients,
  useIsDayOff,
  usePackages,
} from '@/data/store';
import type { AvailabilityRule } from '@/data/types';
import { commonStrings } from '@/ui/strings';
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
  rules: readonly AvailabilityRule[],
  existing: readonly ExistingBooking[],
  nowMs: number,
): LocalDate {
  for (let i = 0; i < DAYS_AHEAD; i++) {
    const day = addDays(today, i);
    if (freeStartTimes(day, durationMin, rules, existing, nowMs).length > 0) return day;
  }
  return today;
}

export function ManualBookingScreen({ nowMs = Date.now() }: { nowMs?: number }) {
  const today = epochToLocalDate(nowMs, DEFAULT_TZ);
  const bookingsState = useBookings();
  const existing = bookingsState.status === 'success' ? bookingsState.data : NO_BOOKINGS;
  const packages = usePackages();
  const clients = useClients();
  const rules = useAvailability();
  const isDayOff = useIsDayOff();
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [values, setValues] = useState<ManualBookingValues>(() => ({
    client: null,
    packageId: packages[0]?.id ?? null,
    customName: '',
    customPrice: '',
    // Tối muộn hôm nay đã hết giờ → mở sẵn ngày gần nhất còn giờ trống (bớt một chạm).
    date: firstDayWithFreeTime(today, packages[0]?.durationMin ?? 60, rules, existing, nowMs),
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
  const selectedPkg = packages.find((p) => p.id === values.packageId);
  const durationMin = selectedPkg?.durationMin ?? 60;
  const free = useMemo(
    () => freeStartTimes(values.date, durationMin, rules, existing, nowMs),
    [values.date, durationMin, rules, existing, nowMs],
  );
  const outsideHours =
    customTime && !isWithinAvailability(values.date, values.time, durationMin, rules);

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

  const save = async () => {
    const result = validateManualBooking(values, packages, existing);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    setSaving(true);
    setSaveError(null);
    // RPC owner_create_manual_booking: server tính lại giá (BR-01) và chặn trùng bằng exclusion constraint.
    const r = await ownerStore.createManualBooking(result.draft);
    setSaving(false);
    if (r.ok) {
      router.back();
      return;
    }
    if (r.error === 'SLOT_TAKEN') setErrors({ time: commonStrings.repoErrors.SLOT_TAKEN });
    else setSaveError(commonStrings.repoErrors[r.error]);
  };

  return (
    <Screen
      footer={
        <>
          <Text style={[styles.summary, !summary && styles.summaryMuted]} numberOfLines={2}>
            {summary ?? s.summaryIncomplete}
          </Text>
          {saveError ? <ErrorText>{saveError}</ErrorText> : null}
          <Button label={s.saveBooking} onPress={() => void save()} loading={saving} />
        </>
      }
    >
      <SectionHeader>{s.client}</SectionHeader>
      <ClientPicker
        clients={clients}
        value={values.client}
        onChange={(client) => set({ client })}
        error={errors.client}
      />

      <SectionHeader>{s.package}</SectionHeader>
      <Choice
        label={s.package}
        value={values.packageId}
        options={[
          ...packages.map((p) => ({ value: p.id, label: p.name })),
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
