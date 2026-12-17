import { describe, expect, it } from 'vitest';
import { computeDepositVnd, formatVnd, isValidPackagePriceVnd, MAX_PRICE_VND } from './money';

describe('computeDepositVnd (BR-01)', () => {
  it.each([
    [1_500_000, 30, 450_000],
    [1_500_000, 0, 0],
    [1_500_000, 100, 1_500_000],
    [0, 30, 0],
    [1_234_567, 30, 371_000], // 370.370,1 → làm tròn lên 371.000
    [999, 50, 999], // làm tròn lên 1.000 nhưng không vượt tổng
    [1_000_000_000, 33, 330_000_000],
    [2_500_001, 10, 251_000],
  ])('total %i, %i%% → %i', (total, pct, expected) => {
    expect(computeDepositVnd(total, pct)).toBe(expected);
  });

  it.each([
    [-1, 30],
    [1.5, 30],
    [1_000_000_001, 30],
    [100_000, -1],
    [100_000, 101],
    [100_000, 12.5],
    [Number.NaN, 30],
  ])('rejects total=%s percent=%s', (total, pct) => {
    expect(() => computeDepositVnd(total, pct)).toThrow(/VALIDATION|must be/);
  });

  it('never exceeds total and is always an integer multiple of 1000 or equal to total', () => {
    for (let total = 0; total <= 200_000; total += 777) {
      for (const pct of [0, 1, 15, 30, 50, 99, 100]) {
        const d = computeDepositVnd(total, pct);
        expect(Number.isInteger(d)).toBe(true);
        expect(d).toBeLessThanOrEqual(total);
        expect(d % 1000 === 0 || d === total).toBe(true);
      }
    }
  });
});

describe('formatVnd', () => {
  it.each([
    [0, '0 ₫'],
    [999, '999 ₫'],
    [1000, '1.000 ₫'],
    [1_500_000, '1.500.000 ₫'],
    [-450_000, '-450.000 ₫'],
  ])('%i → %s', (n, s) => {
    expect(formatVnd(n)).toBe(s);
  });

  it('rejects non-integers', () => {
    expect(() => formatVnd(1.5)).toThrow();
  });
});

describe('isValidPackagePriceVnd (0 ₫ bị chặn)', () => {
  it('rejects 0, negatives, fractions and values above the max', () => {
    expect(isValidPackagePriceVnd(0)).toBe(false);
    expect(isValidPackagePriceVnd(-1000)).toBe(false);
    expect(isValidPackagePriceVnd(1500.5)).toBe(false);
    expect(isValidPackagePriceVnd(Number.NaN)).toBe(false);
    expect(isValidPackagePriceVnd(MAX_PRICE_VND + 1)).toBe(false);
  });
  it('accepts positive integers up to the max', () => {
    expect(isValidPackagePriceVnd(1)).toBe(true);
    expect(isValidPackagePriceVnd(1_500_000)).toBe(true);
    expect(isValidPackagePriceVnd(MAX_PRICE_VND)).toBe(true);
  });
});
