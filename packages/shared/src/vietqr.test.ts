import { describe, expect, it } from 'vitest';
import { buildVietQrPayload, crc16, sanitizeAddInfo, tlv } from './vietqr';

/** Bộ giải TLV chỉ dùng trong test để kiểm tra round-trip. */
function parseTlv(s: string): Map<string, string> {
  const out = new Map<string, string>();
  let i = 0;
  while (i < s.length) {
    const id = s.slice(i, i + 2);
    const len = Number(s.slice(i + 2, i + 4));
    if (!/^\d{2}$/.test(id) || Number.isNaN(len)) throw new Error(`bad TLV at ${i}`);
    out.set(id, s.slice(i + 4, i + 4 + len));
    i += 4 + len;
  }
  if (i !== s.length) throw new Error('trailing bytes');
  return out;
}

const sample = {
  bankBin: '970436',
  accountNo: '0123456789',
  amountVnd: 450_000,
  addInfo: 'SB7K2M9Q',
};

describe('crc16 (CCITT-FALSE)', () => {
  it('matches the standard check value', () => {
    expect(crc16('123456789')).toBe('29B1');
  });

  it('pads to 4 hex chars', () => {
    expect(crc16('')).toBe('FFFF');
  });
});

describe('tlv', () => {
  it('encodes id + 2-digit length + value', () => {
    expect(tlv('58', 'VN')).toBe('5802VN');
    expect(tlv('54', '1500000')).toBe('54071500000');
  });

  it('rejects empty or too long values', () => {
    expect(() => tlv('00', '')).toThrow();
    expect(() => tlv('00', 'x'.repeat(100))).toThrow();
  });
});

describe('buildVietQrPayload', () => {
  const payload = buildVietQrPayload(sample);

  it('has a valid CRC over everything up to and including "6304"', () => {
    const body = payload.slice(0, -4);
    expect(body.endsWith('6304')).toBe(true);
    expect(payload.slice(-4)).toBe(crc16(body));
  });

  it('round-trips the fields per docs/06-vietqr.md', () => {
    const top = parseTlv(payload);
    expect([...top.keys()]).toEqual(['00', '01', '38', '53', '54', '58', '62', '63']);
    expect(top.get('00')).toBe('01');
    expect(top.get('01')).toBe('12');
    expect(top.get('53')).toBe('704');
    expect(top.get('54')).toBe('450000');
    expect(top.get('58')).toBe('VN');

    const merchant = parseTlv(top.get('38') ?? '');
    expect(merchant.get('00')).toBe('A000000727');
    expect(merchant.get('02')).toBe('QRIBFTTA');
    const beneficiary = parseTlv(merchant.get('01') ?? '');
    expect(beneficiary.get('00')).toBe('970436');
    expect(beneficiary.get('01')).toBe('0123456789');

    const additional = parseTlv(top.get('62') ?? '');
    expect(additional.get('08')).toBe('SB7K2M9Q');
  });

  it('is deterministic', () => {
    expect(buildVietQrPayload(sample)).toBe(payload);
  });

  it.each([
    { ...sample, bankBin: '97043' },
    { ...sample, bankBin: '97043a' },
    { ...sample, accountNo: '123' },
    { ...sample, accountNo: '12345678901234567890' },
    { ...sample, amountVnd: 0 },
    { ...sample, amountVnd: -1 },
    { ...sample, amountVnd: 1.5 },
    { ...sample, addInfo: '' },
    { ...sample, addInfo: 'sb7k2m9q' },
    { ...sample, addInfo: 'Đặt cọc' },
    { ...sample, addInfo: 'A'.repeat(26) },
  ])('rejects invalid input %#', (input) => {
    expect(() => buildVietQrPayload(input)).toThrow(/invalid VietQR input/);
  });
});

describe('sanitizeAddInfo', () => {
  it.each([
    ['Đặt cọc chụp ảnh', 'DAT COC CHUP ANH'],
    ['sb7k2m9q', 'SB7K2M9Q'],
    ['  a--b__c  ', 'A B C'],
    ['Nguyễn Văn Ánh – cọc #1', 'NGUYEN VAN ANH COC 1'],
    ['x'.repeat(40), 'X'.repeat(25)],
    ['ABCDEFGHIJKLMNOPQRSTUVWX YZ', 'ABCDEFGHIJKLMNOPQRSTUVWX'],
  ])('%s → %s', (input, expected) => {
    expect(sanitizeAddInfo(input)).toBe(expected);
  });
});
