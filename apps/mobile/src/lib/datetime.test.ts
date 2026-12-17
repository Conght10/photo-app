import {
  DEFAULT_HOLD_HOURS,
  HOLD_HOURS_OPTIONS,
  formatDayShort,
  formatHoldTime,
  formatMoment,
  formatMonthTitle,
  formatPackageMeta,
  formatWhen,
  formatDuration,
  formatTime,
  formatTimeRange,
  relativeDayLabel,
  startOfWeek,
  toLocalDate,
  weekDays,
} from './datetime';

const labels = { today: 'Hôm nay', tomorrow: 'Ngày mai', yesterday: 'Hôm qua' };

describe('datetime (Asia/Ho_Chi_Minh)', () => {
  it('formats UTC instants in Vietnam time', () => {
    expect(formatTime('2026-12-18T02:00:00Z')).toBe('09:00');
    expect(formatTimeRange('2026-12-18T02:00:00Z', '2026-12-18T04:00:00Z')).toBe('09:00–11:00');
  });

  it('assigns the local calendar day across the UTC midnight boundary', () => {
    expect(toLocalDate('2026-12-17T17:30:00Z')).toBe('2026-12-18');
    expect(toLocalDate('2026-12-17T16:59:00Z')).toBe('2026-12-17');
  });

  it('formats short day labels with Vietnamese weekday', () => {
    expect(formatDayShort('2026-12-18')).toBe('T6 18/12');
    expect(formatDayShort('2026-12-20')).toBe('CN 20/12');
  });

  it('labels relative days', () => {
    expect(relativeDayLabel('2026-12-10', '2026-12-10', labels)).toBe('Hôm nay');
    expect(relativeDayLabel('2026-12-11', '2026-12-10', labels)).toBe('Ngày mai');
    expect(relativeDayLabel('2026-12-09', '2026-12-10', labels)).toBe('Hôm qua');
    expect(relativeDayLabel('2026-12-14', '2026-12-10', labels)).toBe('T2 14/12');
  });

  it('starts weeks on Monday', () => {
    expect(startOfWeek('2026-12-10')).toBe('2026-12-07');
    expect(startOfWeek('2026-12-13')).toBe('2026-12-07');
    expect(weekDays('2026-12-07')).toHaveLength(7);
    expect(weekDays('2026-12-07').at(-1)).toBe('2026-12-13');
  });
});

describe('formatDuration', () => {
  it('reads naturally in Vietnamese', () => {
    expect(formatDuration(45)).toBe('45 phút');
    expect(formatDuration(120)).toBe('2 giờ');
    expect(formatDuration(90)).toBe('1 giờ 30 phút');
  });
});

describe('formatWhen / formatMoment / formatMonthTitle / formatPackageMeta / formatHoldTime', () => {
  // 2026-12-18T06:00Z = 13:00 giờ VN (T6 18/12)
  const start = '2026-12-18T06:00:00Z';
  const end = '2026-12-18T08:00:00Z';

  it('formats a future shoot as weekday + date + time range', () => {
    expect(formatWhen(start, end, { now: '2026-12-10T00:00:00Z' })).toBe('T6 18/12 · 13:00–15:00');
  });

  it('uses Hôm nay / Ngày mai relative to Vietnam time, not UTC', () => {
    expect(formatWhen(start, end, { now: '2026-12-18T01:00:00Z' })).toBe('Hôm nay · 13:00–15:00');
    // 2026-12-17T20:00Z = 03:00 ngày 18/12 giờ VN → vẫn là "Hôm nay"
    expect(formatWhen(start, end, { now: '2026-12-17T20:00:00Z' })).toBe('Hôm nay · 13:00–15:00');
    // 2026-12-17T10:00Z = 17:00 ngày 17/12 giờ VN → "Ngày mai"
    expect(formatWhen(start, end, { now: '2026-12-17T10:00:00Z' })).toBe('Ngày mai · 13:00–15:00');
  });

  it('shows only the start time when there is no end', () => {
    expect(formatWhen(start, null, { now: '2026-12-10T00:00:00Z' })).toBe('T6 18/12 · 13:00');
  });

  it('formats history moments with the clock time', () => {
    expect(formatMoment('2026-12-15T07:02:00Z')).toBe('T3 15/12 · 14:02');
    // qua nửa đêm UTC → sang ngày hôm sau theo giờ VN
    expect(formatMoment('2026-12-14T18:30:00Z')).toBe('T3 15/12 · 01:30');
  });

  it('formats month titles', () => {
    expect(formatMonthTitle('2026-12-18')).toBe('Tháng 12, 2026');
    expect(formatMonthTitle('2027-01-02')).toBe('Tháng 1, 2027');
  });

  it('formats package meta with computed deposit (BR-01)', () => {
    expect(formatPackageMeta({ priceVnd: 1_500_000, durationMin: 120, depositPercent: 30 })).toBe(
      '1.500.000 ₫ · 2 giờ · cọc 30% (450.000 ₫)',
    );
    expect(formatPackageMeta({ priceVnd: 800_000, durationMin: 90, depositPercent: 0 })).toBe(
      '800.000 ₫ · 1 giờ 30 phút · không cần cọc',
    );
  });

  it('formats hold time from profile hours', () => {
    expect(formatHoldTime(DEFAULT_HOLD_HOURS)).toBe('6 giờ');
    expect(HOLD_HOURS_OPTIONS.map(formatHoldTime)).toEqual(['2 giờ', '6 giờ', '24 giờ', '48 giờ']);
  });
});
