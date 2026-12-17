import {
  computeDepositVnd,
  computeSlots,
  isOccupying,
  normalizePhone,
  parseTimeOfDay,
  weekdayOf,
  zonedToEpoch,
  type BookingStatus,
  type LocalDate,
} from '@shotbook/shared';
import { DEFAULT_TZ, formatTime, formatTimeRange } from '@/lib/datetime';
import { parsePositiveVnd } from '@/lib/money-input';
import { bookingStrings as s } from './strings';

export type AvailabilityRule = { weekday: number; start: string; end: string };
export type PackageOption = {
  id: string;
  name: string;
  priceVnd: number;
  durationMin: number;
  depositPercent: number;
};

/** Lịch đã có, dùng để kiểm tra trùng giờ (BF-06 bước 3). */
export type ExistingBooking = {
  clientName: string;
  startsAt: string;
  endsAt: string;
  status: BookingStatus;
};

export type ManualBookingValues = {
  client: { kind: 'existing'; id: string } | { kind: 'new'; name: string; phone: string } | null;
  packageId: string | 'custom' | null;
  customName: string;
  customPrice: string;
  date: LocalDate;
  time: string;
  depositState: 'paid' | 'none';
  depositReceived: string;
};

export type ManualBookingDraft = {
  client: { kind: 'existing'; id: string } | { kind: 'new'; name: string; phone: string };
  /** null = dịch vụ tuỳ chỉnh (không có trong danh sách gói). */
  packageId: string | null;
  packageName: string;
  durationMin: number;
  totalVnd: number;
  depositVnd: number;
  paidVnd: number;
  startsAt: string;
  endsAt: string;
};

export type FieldErrors = Partial<
  Record<'client' | 'package' | 'customPrice' | 'time' | 'depositReceived', string>
>;

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const CUSTOM_DURATION_MIN = 60;
const CUSTOM_DEPOSIT_PERCENT = 30;

/** Kiểm tra form M7. Giá cuối cùng vẫn do server tính lại từ packages (BR-01). */
export function validateManualBooking(
  v: ManualBookingValues,
  packages: readonly PackageOption[],
  existing: readonly ExistingBooking[] = [],
): { ok: true; draft: ManualBookingDraft } | { ok: false; errors: FieldErrors } {
  const errors: FieldErrors = {};

  let client: ManualBookingDraft['client'] | null = null;
  if (!v.client) errors.client = s.pickClient;
  else if (v.client.kind === 'existing') client = v.client;
  else {
    const name = v.client.name.trim();
    const phone = normalizePhone(v.client.phone);
    if (!name) errors.client = s.nameRequired;
    else if (!phone) errors.client = s.phoneInvalid;
    else client = { kind: 'new', name, phone };
  }

  let pkg: { name: string; priceVnd: number; durationMin: number; depositPercent: number } | null =
    null;
  if (v.packageId === 'custom') {
    const price = parsePositiveVnd(v.customPrice);
    if (!v.customName.trim()) errors.package = s.pickPackage;
    if (price === null) errors.customPrice = s.priceInvalid;
    if (price !== null && v.customName.trim())
      pkg = {
        name: v.customName.trim(),
        priceVnd: price,
        durationMin: CUSTOM_DURATION_MIN,
        depositPercent: CUSTOM_DEPOSIT_PERCENT,
      };
  } else {
    pkg = packages.find((p) => p.id === v.packageId) ?? null;
    if (!pkg) errors.package = s.pickPackage;
  }

  if (!TIME_RE.test(v.time)) errors.time = s.timeInvalid;

  let paidVnd = 0;
  if (v.depositState === 'paid') {
    const paid = parsePositiveVnd(v.depositReceived);
    if (paid === null) errors.depositReceived = s.depositAmountError;
    else paidVnd = paid;
  }

  if (Object.keys(errors).length > 0 || !client || !pkg) return { ok: false, errors };

  const start = zonedToEpoch(v.date, parseTimeOfDay(v.time), DEFAULT_TZ);
  const end = start + pkg.durationMin * 60_000;
  const conflict = findConflict(start, end, existing);
  if (conflict)
    return {
      ok: false,
      errors: {
        time: s.conflictWith(
          conflict.clientName,
          formatTimeRange(conflict.startsAt, conflict.endsAt),
        ),
      },
    };
  return {
    ok: true,
    draft: {
      client,
      packageId: v.packageId === 'custom' ? null : v.packageId,
      packageName: pkg.name,
      durationMin: pkg.durationMin,
      totalVnd: pkg.priceVnd,
      depositVnd: computeDepositVnd(pkg.priceVnd, pkg.depositPercent),
      paidVnd,
      startsAt: new Date(start).toISOString(),
      endsAt: new Date(end).toISOString(),
    },
  };
}

/** Cảnh báo vàng nếu buổi chụp nằm ngoài giờ rảnh (M7) — chỉ cảnh báo, không chặn. */
export function isWithinAvailability(
  date: LocalDate,
  time: string,
  durationMin: number,
  rules: readonly AvailabilityRule[],
): boolean {
  if (!TIME_RE.test(time)) return true;
  const start = parseTimeOfDay(time);
  const end = start + durationMin;
  const wd = weekdayOf(date);
  return rules.some(
    (r) => r.weekday === wd && parseTimeOfDay(r.start) <= start && end <= parseTimeOfDay(r.end),
  );
}

/** Lịch đang chiếm giờ đầu tiên chồng lên [startMs, endMs). DB vẫn chặn bằng exclusion constraint. */
export function findConflict(
  startMs: number,
  endMs: number,
  existing: readonly ExistingBooking[],
): ExistingBooking | null {
  return (
    existing.find(
      (b) =>
        isOccupying(b.status) && startMs < Date.parse(b.endsAt) && Date.parse(b.startsAt) < endMs,
    ) ?? null
  );
}

/** Giờ bắt đầu còn trống trong giờ rảnh của ngày `date` (HH:MM, bước 30 phút). */
export function freeStartTimes(
  date: LocalDate,
  durationMin: number,
  rules: readonly AvailabilityRule[],
  existing: readonly ExistingBooking[],
  nowMs: number,
): string[] {
  const slots = computeSlots({
    timeZone: DEFAULT_TZ,
    rules: rules.map((r) => ({ weekday: r.weekday, startTime: r.start, endTime: r.end })),
    timeOff: [],
    busy: existing
      .filter((b) => isOccupying(b.status))
      .map((b) => ({ startsAt: new Date(b.startsAt), endsAt: new Date(b.endsAt) })),
    durationMin,
    // Thợ tự tạo lịch: không áp đệm/báo trước như khách, chỉ không xếp vào giờ đã qua.
    bufferMin: 0,
    minNoticeHours: 0,
    now: new Date(nowMs),
    fromDate: date,
    toDate: date,
  });
  return (slots[date] ?? []).map((iso) => formatTime(iso));
}
