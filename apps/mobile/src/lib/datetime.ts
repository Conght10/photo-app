import { addDays, diffDays, epochToLocalDate, weekdayOf, type LocalDate } from '@shotbook/shared';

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
