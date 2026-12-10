import { AppError } from './errors';
import {
  type LocalDate,
  addDays,
  diffDays,
  parseTimeOfDay,
  weekdayOf,
  zonedToEpoch,
} from './time';

/**
 * Tính giờ trống (BR-02). Hàm thuần: cùng input → cùng output.
 * DB (exclusion constraint) vẫn là chốt chặn cuối cùng.
 */

export const SLOT_STEP_MIN = 30;
export const MAX_RANGE_DAYS = 31;
export const MAX_DAYS_AHEAD = 180;

export type AvailabilityRule = { weekday: number; startTime: string; endTime: string };
export type TimeRange = { startsAt: Date; endsAt: Date };

export type SlotInput = {
  timeZone: string;
  rules: readonly AvailabilityRule[];
  timeOff: readonly TimeRange[];
  /** Booking đang chiếm giờ — đã loại hold quá hạn (BR-07). */
  busy: readonly TimeRange[];
  durationMin: number;
  bufferMin: number;
  minNoticeHours: number;
  now: Date;
  fromDate: LocalDate;
  /** Bao gồm ngày này. */
  toDate: LocalDate;
  stepMin?: number;
};

/** Kết quả: mỗi ngày trong khoảng → danh sách thời điểm bắt đầu (ISO UTC), tăng dần. */
export type SlotsByDate = Record<LocalDate, string[]>;

const MIN = 60_000;

function overlaps(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return aStart < bEnd && bStart < aEnd;
}

export function computeSlots(input: SlotInput): SlotsByDate {
  const step = input.stepMin ?? SLOT_STEP_MIN;
  if (!Number.isInteger(input.durationMin) || input.durationMin < 15 || input.durationMin > 960) {
    throw new AppError('VALIDATION', 'durationMin out of range');
  }
  if (!Number.isInteger(input.bufferMin) || input.bufferMin < 0) {
    throw new AppError('VALIDATION', 'bufferMin must be >= 0');
  }
  if (!Number.isInteger(step) || step <= 0) throw new AppError('VALIDATION', 'stepMin must be > 0');
  const span = diffDays(input.fromDate, input.toDate);
  if (span < 0 || span >= MAX_RANGE_DAYS) {
    throw new AppError('VALIDATION', `date range must be 1..${MAX_RANGE_DAYS} days`);
  }

  const nowMs = input.now.getTime();
  const earliest = nowMs + input.minNoticeHours * 60 * MIN;
  const latest = nowMs + MAX_DAYS_AHEAD * 24 * 60 * MIN;
  const durMs = input.durationMin * MIN;
  const bufMs = input.bufferMin * MIN;

  const blocked = [
    ...input.timeOff.map((r) => [r.startsAt.getTime(), r.endsAt.getTime()] as const),
    ...input.busy.map((r) => [r.startsAt.getTime() - bufMs, r.endsAt.getTime() + bufMs] as const),
  ];

  const result: SlotsByDate = {};
  for (let i = 0; i <= span; i++) {
    const date = addDays(input.fromDate, i);
    const weekday = weekdayOf(date);
    const starts = new Set<number>();

    for (const rule of input.rules) {
      if (rule.weekday !== weekday) continue;
      const winStart = zonedToEpoch(date, parseTimeOfDay(rule.startTime), input.timeZone);
      const winEnd = zonedToEpoch(date, parseTimeOfDay(rule.endTime), input.timeZone);
      for (let t = winStart; t + durMs <= winEnd; t += step * MIN) {
        if (t < earliest || t > latest) continue;
        const end = t + durMs;
        if (blocked.some(([bs, be]) => overlaps(t, end, bs, be))) continue;
        starts.add(t);
      }
    }

    result[date] = [...starts].sort((a, b) => a - b).map((t) => new Date(t).toISOString());
  }
  return result;
}
