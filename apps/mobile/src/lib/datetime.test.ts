import {
  formatDayShort,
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
