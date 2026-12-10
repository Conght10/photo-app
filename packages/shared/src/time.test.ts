import { describe, expect, it } from 'vitest';
import {
  addDays,
  diffDays,
  epochToLocalDate,
  parseLocalDate,
  parseTimeOfDay,
  weekdayOf,
  zonedToEpoch,
} from './time';

const VN = 'Asia/Ho_Chi_Minh';

describe('time helpers', () => {
  it('converts VN local time to UTC (UTC+7, no DST)', () => {
    expect(new Date(zonedToEpoch('2026-12-20', 9 * 60, VN)).toISOString()).toBe(
      '2026-12-20T02:00:00.000Z',
    );
    expect(new Date(zonedToEpoch('2026-12-20', 0, VN)).toISOString()).toBe(
      '2026-12-19T17:00:00.000Z',
    );
  });

  it('handles DST zones (America/New_York)', () => {
    // 2026-03-08: đồng hồ nhảy 02:00 → 03:00; 09:00 là EDT (UTC-4)
    expect(new Date(zonedToEpoch('2026-03-08', 9 * 60, 'America/New_York')).toISOString()).toBe(
      '2026-03-08T13:00:00.000Z',
    );
    expect(new Date(zonedToEpoch('2026-01-08', 9 * 60, 'America/New_York')).toISOString()).toBe(
      '2026-01-08T14:00:00.000Z',
    );
  });

  it('gets the local date of an instant', () => {
    expect(epochToLocalDate(Date.parse('2026-12-19T17:30:00Z'), VN)).toBe('2026-12-20');
    expect(epochToLocalDate(Date.parse('2026-12-19T16:59:59Z'), VN)).toBe('2026-12-19');
  });

  it('computes weekday, addDays, diffDays', () => {
    expect(weekdayOf('2026-12-20')).toBe(0); // Chủ nhật
    expect(weekdayOf('2026-12-21')).toBe(1);
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(diffDays('2026-12-01', '2026-12-31')).toBe(30);
    expect(diffDays('2026-12-31', '2026-12-01')).toBe(-30);
  });

  it('validates dates and times', () => {
    expect(() => parseLocalDate('2026-02-30')).toThrow();
    expect(() => parseLocalDate('2026-1-1')).toThrow();
    expect(parseTimeOfDay('09:30')).toBe(570);
    expect(parseTimeOfDay('18:00:00')).toBe(1080);
    expect(() => parseTimeOfDay('24:00')).toThrow();
    expect(() => parseTimeOfDay('9:00')).toThrow();
  });

  it('rejects unknown time zones', () => {
    expect(() => zonedToEpoch('2026-12-20', 0, 'Mars/Olympus')).toThrow(/time zone/);
  });
});
