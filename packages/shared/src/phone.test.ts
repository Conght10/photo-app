import { describe, expect, it } from 'vitest';
import { formatPhoneVn, normalizePhone, zaloLink } from './phone';

describe('normalizePhone', () => {
  it.each([
    ['0901234567', '+84901234567'],
    ['090 123 4567', '+84901234567'],
    ['0901.234.567', '+84901234567'],
    ['(090) 123-4567', '+84901234567'],
    ['84901234567', '+84901234567'],
    ['+84901234567', '+84901234567'],
    ['+84 901 234 567', '+84901234567'],
    ['0351234567', '+84351234567'],
    ['0761234567', '+84761234567'],
    ['0861234567', '+84861234567'],
    ['+14155552671', '+14155552671'],
    ['+6591234567', '+6591234567'],
  ])('%s → %s', (input, expected) => {
    expect(normalizePhone(input)).toBe(expected);
  });

  it.each([
    '',
    'abc',
    '090123456', // thiếu số
    '09012345678', // thừa số
    '0201234567', // không phải di động
    '0101234567',
    '+840201234567',
    '901234567', // thiếu 0 đầu, không có +
    '+0123456789',
    '+12',
    '0901234567x',
  ])('rejects %s', (input) => {
    expect(normalizePhone(input)).toBeNull();
  });
});

describe('formatPhoneVn & zaloLink', () => {
  it('formats VN numbers', () => {
    expect(formatPhoneVn('+84901234567')).toBe('0901 234 567');
    expect(formatPhoneVn('+14155552671')).toBe('+14155552671');
  });

  it('builds zalo links only for VN numbers', () => {
    expect(zaloLink('+84901234567')).toBe('https://zalo.me/0901234567');
    expect(zaloLink('+14155552671')).toBeNull();
  });
});
