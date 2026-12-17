import { formatMoneyInput, parsePositiveVnd } from './money-input';

describe('formatMoneyInput', () => {
  it('nhóm nghìn bằng dấu chấm khi gõ', () => {
    expect(formatMoneyInput('1500000')).toBe('1.500.000');
    expect(formatMoneyInput('1.500.0000')).toBe('15.000.000');
    expect(formatMoneyInput('abc')).toBe('');
    expect(formatMoneyInput('0012')).toBe('12');
  });
  it('kết quả vẫn đọc lại được bằng parsePositiveVnd', () => {
    expect(parsePositiveVnd(formatMoneyInput('1500000'))).toBe(1_500_000);
  });
});

describe('parsePositiveVnd (setup step 2 shares the 0 ₫ rule)', () => {
  it('rejects 0 and accepts positive amounts', () => {
    expect(parsePositiveVnd('0')).toBeNull();
    expect(parsePositiveVnd('0 ₫')).toBeNull();
    expect(parsePositiveVnd('1.500.000 ₫')).toBe(1_500_000);
  });
});
