import type { LocalDate } from '@shotbook/shared';

/** Hiển thị ngày/giờ cho W2–W3 theo giờ Việt Nam (CLAUDE.md §3). Khi nối API dùng timezone của thợ. */
export const BOOKING_TZ = 'Asia/Ho_Chi_Minh';

const WEEKDAY_SHORT = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'] as const;

const hm = new Intl.DateTimeFormat('en-GB', {
  timeZone: BOOKING_TZ,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

export function localDateOf(at: Date): LocalDate {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: BOOKING_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(at) as LocalDate;
}

/** "2026-12-18" → { weekday: "T6", day: "18", short: "T6 18/12" } */
export function dayParts(date: LocalDate): { weekday: string; day: string; short: string } {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const weekday = WEEKDAY_SHORT[new Date(Date.UTC(y, m - 1, d)).getUTCDay()] ?? '';
  const day = String(d).padStart(2, '0');
  return { weekday, day, short: `${weekday} ${day}/${String(m).padStart(2, '0')}` };
}

export function timeOf(iso: string): string {
  return hm.format(new Date(iso));
}

export function timeRange(iso: string, durationMin: number): string {
  return `${timeOf(iso)}–${timeOf(new Date(Date.parse(iso) + durationMin * 60_000).toISOString())}`;
}

export type Period = 'morning' | 'afternoon' | 'evening';

/** Sáng < 12:00 ≤ chiều < 17:00 ≤ tối — để khách quét nhanh theo buổi. */
export function groupByPeriod(isos: readonly string[]): { period: Period; slots: string[] }[] {
  const groups: Record<Period, string[]> = { morning: [], afternoon: [], evening: [] };
  for (const iso of isos) {
    const hour = Number(timeOf(iso).slice(0, 2));
    groups[hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening'].push(iso);
  }
  return (['morning', 'afternoon', 'evening'] as const)
    .map((period) => ({ period, slots: groups[period] }))
    .filter((g) => g.slots.length > 0);
}
