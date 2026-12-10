import { describe, expect, it } from 'vitest';
import { formatRemaining } from './countdown';

describe('formatRemaining', () => {
  it.each([
    [0, '0:00:00'],
    [-5000, '0:00:00'],
    [59_999, '0:00:59'],
    [5 * 3600_000 + 7 * 60_000 + 9_000, '5:07:09'],
    [86_400_000 - 1000, '23:59:59'],
    [86_400_000, '1 ngày 0 giờ'],
    [191 * 3600_000 + 7 * 60_000, '7 ngày 23 giờ'],
  ])('%i ms → %s', (ms, expected) => {
    expect(formatRemaining(ms)).toBe(expected);
  });
});
