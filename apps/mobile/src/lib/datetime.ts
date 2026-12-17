import {
  addDays,
  computeDepositVnd,
  diffDays,
  epochToLocalDate,
  formatVnd,
  weekdayOf,
  type LocalDate,
} from '@shotbook/shared';

/** Múi giờ hiển thị mặc định (CLAUDE.md §3). Khi nối API sẽ lấy từ profiles.timezone. */
export const DEFAULT_TZ = 'Asia/Ho_Chi_Minh';

const WEEKDAY_SHORT = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'] as const;
const WEEKDAY_LONG = [
  'Chủ nhật',
  'Thứ hai',
  'Thứ ba',
  'Thứ tư',
  'Thứ năm',
  'Thứ sáu',
  'Thứ bảy',
] as const;

const timeFormatters = new Map<string, Intl.DateTimeFormat>();
function timeFormatter(timeZone: string): Intl.DateTimeFormat {
  let f = timeFormatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
    timeFormatters.set(timeZone, f);
  }
  return f;
}

export function toLocalDate(iso: string, timeZone = DEFAULT_TZ): LocalDate {
  return epochToLocalDate(Date.parse(iso), timeZone);
}

/** "09:00" theo múi giờ hồ sơ. */
export function formatTime(iso: string, timeZone = DEFAULT_TZ): string {
  return timeFormatter(timeZone).format(new Date(iso));
}

export function formatTimeRange(startIso: string, endIso: string, timeZone = DEFAULT_TZ): string {
  return `${formatTime(startIso, timeZone)}–${formatTime(endIso, timeZone)}`;
}

/** "T5 18/12" */
export function formatDayShort(date: LocalDate): string {
  const [, m, d] = date.split('-');
  return `${WEEKDAY_SHORT[weekdayOf(date)] ?? ''} ${d}/${m}`;
}

export function weekdayShort(date: LocalDate): string {
  return WEEKDAY_SHORT[weekdayOf(date)] ?? '';
}

/** Nhãn nhóm ngày: "Hôm nay" / "Ngày mai" / "Hôm qua" / "T5 18/12". */
export function relativeDayLabel(
  date: LocalDate,
  today: LocalDate,
  labels: { today: string; tomorrow: string; yesterday: string },
): string {
  const diff = diffDays(today, date);
  if (diff === 0) return labels.today;
  if (diff === 1) return labels.tomorrow;
  if (diff === -1) return labels.yesterday;
  return formatDayShort(date);
}

/** Thứ Hai của tuần chứa `date` (tuần bắt đầu thứ Hai như lịch VN). */
export function startOfWeek(date: LocalDate): LocalDate {
  const wd = weekdayOf(date);
  return addDays(date, wd === 0 ? -6 : 1 - wd);
}

export function weekDays(monday: LocalDate): LocalDate[] {
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

/** "Thứ năm" */
export function weekdayLong(date: LocalDate): string {
  return WEEKDAY_LONG[weekdayOf(date)] ?? '';
}

/** 90 → "1 giờ 30 phút", 120 → "2 giờ", 45 → "45 phút". */
export function formatDuration(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h === 0) return `${m} phút`;
  return m === 0 ? `${h} giờ` : `${h} giờ ${m} phút`;
}

const RELATIVE_LABELS = { today: 'Hôm nay', tomorrow: 'Ngày mai', yesterday: 'Hôm qua' } as const;

type Instant = string | number | Date;
const toEpoch = (v: Instant): number => (typeof v === 'string' ? Date.parse(v) : +v);

/**
 * Thời điểm của một buổi (C1): "T6 18/12 · 13:00–15:00"; hôm nay/ngày mai/hôm qua thì "Hôm nay · 13:00–15:00".
 * `endIso` bỏ trống → chỉ giờ bắt đầu. `now` truyền vào để test ổn định (mặc định: bây giờ).
 */
export function formatWhen(
  startIso: string,
  endIso: string | null = null,
  opts: { now?: Instant; timeZone?: string } = {},
): string {
  const tz = opts.timeZone ?? DEFAULT_TZ;
  const today = epochToLocalDate(toEpoch(opts.now ?? Date.now()), tz);
  const day = relativeDayLabel(toLocalDate(startIso, tz), today, RELATIVE_LABELS);
  const time = endIso ? formatTimeRange(startIso, endIso, tz) : formatTime(startIso, tz);
  return `${day} · ${time}`;
}

/** Mốc xảy ra (lịch sử): "T3 15/12 · 14:02" — luôn ngày cụ thể, không dùng "Hôm nay". */
export function formatMoment(iso: string, timeZone = DEFAULT_TZ): string {
  return `${formatDayShort(toLocalDate(iso, timeZone))} · ${formatTime(iso, timeZone)}`;
}

/** Tiêu đề tháng: "Tháng 12, 2026". `date` = bất kỳ ngày trong tháng. */
export function formatMonthTitle(date: LocalDate): string {
  const [y, m] = date.split('-');
  return `Tháng ${Number(m)}, ${y}`;
}

/**
 * Mô tả gói (C13): "1.500.000 ₫ · 2 giờ · cọc 30% (450.000 ₫)". Cọc 0% → "không cần cọc".
 * Tiền cọc tính bằng `computeDepositVnd` (BR-01) — chỉ để hiển thị, server tính lại.
 */
export function formatPackageMeta(pkg: {
  priceVnd: number;
  durationMin: number;
  depositPercent: number;
}): string {
  const base = `${formatVnd(pkg.priceVnd)} · ${formatDuration(pkg.durationMin)}`;
  if (pkg.depositPercent === 0) return `${base} · không cần cọc`;
  const deposit = formatVnd(computeDepositVnd(pkg.priceVnd, pkg.depositPercent));
  return `${base} · cọc ${pkg.depositPercent}% (${deposit})`;
}

/** Hạn giữ chỗ lấy từ hồ sơ thợ (BR-09: 2/6/24/48 giờ, mặc định 6) — không viết cứng "24 giờ". */
export const HOLD_HOURS_OPTIONS = [2, 6, 24, 48] as const;
export const DEFAULT_HOLD_HOURS = 6;

/** 6 → "6 giờ"; 24 → "24 giờ"; 48 → "48 giờ". */
export function formatHoldTime(hours: number): string {
  return `${hours} giờ`;
}
