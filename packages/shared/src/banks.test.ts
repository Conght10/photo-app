import { describe, expect, it } from 'vitest';
import { bankAccountSchema, findBank, normalizeAccountName } from './banks';

describe('normalizeAccountName', () => {
  it('strips Vietnamese diacritics and uppercases', () => {
    expect(normalizeAccountName('Nguyễn Văn Đức')).toBe('NGUYEN VAN DUC');
  });
  it('drops symbols, collapses spaces and caps at 50 chars', () => {
    expect(normalizeAccountName('  trần---thị   bé! ')).toBe('TRAN THI BE');
    expect(normalizeAccountName('a'.repeat(60))).toHaveLength(50);
  });
});

describe('bankAccountSchema', () => {
  it('accepts a known BIN with valid account', () => {
    expect(
      bankAccountSchema.safeParse({
        bin: '970436',
        accountNo: '0123456789',
        accountName: 'NGUYEN AN',
      }).success,
    ).toBe(true);
  });
  it('rejects unknown BIN, non-digit account and lowercase name', () => {
    expect(
      bankAccountSchema.safeParse({ bin: '000000', accountNo: '0123', accountName: 'A' }).success,
    ).toBe(false);
    expect(
      bankAccountSchema.safeParse({ bin: '970436', accountNo: '12a4', accountName: 'A' }).success,
    ).toBe(false);
    expect(
      bankAccountSchema.safeParse({ bin: '970436', accountNo: '1234', accountName: 'an' }).success,
    ).toBe(false);
  });
  it('findBank looks up by BIN', () => {
    expect(findBank('970436')?.shortName).toBe('Vietcombank');
  });
});
