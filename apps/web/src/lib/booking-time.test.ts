import { describe, expect, it } from 'vitest';
import { dayParts, groupByPeriod, localDateOf, timeOf, timeRange } from './booking-time';

describe('booking-time (W2, giờ Việt Nam)', () => {
  it('formats local date and weekday in Vietnamese short form', () => {
    expect(localDateOf(new Date('2026-12-17T18:30:00Z'))).toBe('2026-12-18');
    expect(dayParts('2026-12-18')).toEqual({ weekday: 'T6', day: '18', short: 'T6 18/12' });
    expect(dayParts('2026-12-20').weekday).toBe('CN');
  });

  it('shows times and ranges in GMT+7', () => {
    expect(timeOf('2026-12-18T02:00:00.000Z')).toBe('09:00');
    expect(timeRange('2026-12-18T02:00:00.000Z', 90)).toBe('09:00–10:30');
  });

  it('groups slots by morning / afternoon / evening and drops empty groups', () => {
    const slots = ['2026-12-18T01:00:00.000Z', '2026-12-18T07:30:00.000Z'];
    expect(groupByPeriod(slots)).toEqual([
      { period: 'morning', slots: [slots[0]] },
      { period: 'afternoon', slots: [slots[1]] },
    ]);
  });
});
