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
import { Pressable, StyleSheet } from 'react-native';
import { DEFAULT_TZ, formatDayShort, formatPackageMeta, formatTimeRange } from '@/lib/datetime';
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
import { BOTTOM_BAR_SUMMARY_CLEARANCE, BottomBar } from '@/ui/BottomBar';
import { Card } from '@/ui/Card';
import { Checkbox } from '@/ui/Checkbox';
import { Choice } from '@/ui/Choice';
import { ConfirmDialog } from '@/ui/ConfirmDialog';
import { DayStrip } from '@/ui/DayStrip';
import { CloseIcon } from '@/ui/icons';
import { MoneyField } from '@/ui/MoneyField';
import { Screen } from '@/ui/Screen';
import { Body, ErrorText, SectionHeader } from '@/ui/Text';
import { TextField } from '@/ui/TextField';
import { TimeSlotGrid } from '@/ui/TimeSlotGrid';
import { color, minTouch } from '@/ui/tokens';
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
const CLOSE_HIT_SLOP = 4;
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
  const allPackages = usePackages();
  const packages = useMemo(() => allPackages.filter((p) => p.active !== false), [allPackages]);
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
  const [leaving, setLeaving] = useState(false);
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
  // Ngày làm việc nhưng không còn giờ trống cho gói đang chọn → nhãn "Kín" (ngày nghỉ hiện "Nghỉ").
  const fullDays = useMemo(
    () =>
      new Set(
        days.filter(
          (d) => !isDayOff(d) && freeStartTimes(d, durationMin, rules, existing, nowMs).length === 0,
        ),
      ),
    [days, isDayOff, durationMin, rules, existing, nowMs],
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

  // Đã nhập dở thì hỏi trước khi đóng (T3).
  const dirty =
    values.client !== null || values.time !== '' || values.customName !== '' || customTime;
  const close = () => {
    if (dirty && !saving) setLeaving(true);
    else router.back();
  };

  const packageDeposit = selectedPkg
    ? formatVnd(computeDepositVnd(selectedPkg.priceVnd, selectedPkg.depositPercent))
    : undefined;

  return (
    <Screen
      topRight={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={s.closeA11y}
          onPress={close}
          hitSlop={CLOSE_HIT_SLOP}
          style={styles.close}
        >
          <CloseIcon size={22} color={color.ink} />
        </Pressable>
      }
      eyebrow={s.manualEyebrow}
      title={s.manualHeading}
      subtitle={s.manualIntro}
      bottomBarClearance={BOTTOM_BAR_SUMMARY_CLEARANCE}
      bottomBar={
        <BottomBar summary={summary ?? s.summaryIncomplete} muted={!summary}>
          {saveError ? <ErrorText>{saveError}</ErrorText> : null}
          <Button size="lg" label={s.saveBooking} onPress={() => void save()} loading={saving} />
        </BottomBar>
      }
    >
      <Card>
        <SectionHeader>{s.client}</SectionHeader>
        <ClientPicker
          clients={clients}
          value={values.client}
          onChange={(client) => set({ client })}
          error={errors.client}
        />
      </Card>

      <Card>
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
        {selectedPkg ? <Body muted>{formatPackageMeta(selectedPkg)}</Body> : null}
        {values.packageId === 'custom' ? (
          <>
            <TextField
              label={s.customName}
              value={values.customName}
              onChangeText={(customName) => set({ customName })}
            />
            <MoneyField
              label={s.customPrice}
              value={values.customPrice}
              onChangeValue={(customPrice) => set({ customPrice })}
              error={errors.customPrice ?? null}
            />
          </>
        ) : null}
        {errors.package ? <ErrorText>{errors.package}</ErrorText> : null}
      </Card>

      <Card>
        <SectionHeader>{s.dateTime}</SectionHeader>
        <DayStrip
          days={days}
          selected={values.date}
          onSelect={pickDate}
          isDayOff={isDayOff}
          isFull={(d) => fullDays.has(d)}
          a11yLabel={s.dateA11y}
        />
        {free.length === 0 && !customTime ? <Body muted>{s.noFreeTimes}</Body> : null}
        <TimeSlotGrid
          label={s.freeTimes}
          slots={free.map((time) => ({ time }))}
          value={customTime ? null : values.time || null}
          onChange={(time) => {
            setCustomTime(false);
            set({ time });
            setErrors(withoutTimeError);
          }}
        />
        <Choice
          label={s.otherTime}
          value={customTime ? OTHER_TIME : null}
          options={[{ value: OTHER_TIME, label: s.otherTime }]}
          onChange={() => {
            setCustomTime(!customTime);
            set({ time: '' });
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
      </Card>

      <Card>
        <SectionHeader>{s.depositState}</SectionHeader>
        <Checkbox
          label={s.depositPaid}
          hint={s.depositPaidHint}
          {...(packageDeposit ? { trailing: packageDeposit } : {})}
          checked={values.depositState === 'paid'}
          onChange={(on) => pickDeposit(on ? 'paid' : 'none')}
        />
        {values.depositState === 'paid' ? (
          <MoneyField
            label={s.depositReceived}
            value={values.depositReceived}
            onChangeValue={(depositReceived) => set({ depositReceived })}
            error={errors.depositReceived ?? null}
          />
        ) : null}
      </Card>

      <ConfirmDialog
        visible={leaving}
        title={s.leaveTitle}
        body={s.leaveBody}
        confirmLabel={s.leaveYes}
        cancelLabel={s.leaveStay}
        tone="danger"
        onConfirm={() => {
          setLeaving(false);
          router.back();
        }}
        onCancel={() => setLeaving(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  close: {
    width: minTouch,
    height: minTouch,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
