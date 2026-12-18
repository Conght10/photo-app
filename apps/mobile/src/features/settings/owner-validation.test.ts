import { validateAvailability, validatePackage } from './owner-validation';

describe('owner management validation', () => {
  it('accepts the package boundary limits and integer VND', () => {
    expect(validatePackage({ name: 'A'.repeat(80), price: '1000000000', duration: '960', deposit: '100' }).ok).toBe(true);
    expect(validatePackage({ name: ' ', price: '1.5', duration: '14', deposit: '101' }).ok).toBe(false);
  });

  it('blocks a 0 ₫ package (owner decision) while accepting 1 ₫', () => {
    const base = { name: 'A', duration: '60', deposit: '30' };
    const zero = validatePackage({ ...base, price: '0' });
    expect(zero.ok).toBe(false);
    expect(zero.ok === false && zero.errors.price).toBeTruthy();
    expect(validatePackage({ ...base, price: '1' }).ok).toBe(true);
  });

  it('rejects end times before starts and overlapping weekly ranges', () => {
    expect(validateAvailability([{ weekday: 1, start: '10:00', end: '09:59' }])).toBeTruthy();
    expect(validateAvailability([
      { weekday: 2, start: '09:00', end: '12:00' },
      { weekday: 2, start: '11:59', end: '14:00' },
    ])).toBeTruthy();
  });

  it('accepts adjacent ranges and separate weekdays', () => {
    expect(validateAvailability([
      { weekday: 1, start: '09:00', end: '12:00' },
      { weekday: 1, start: '12:00', end: '14:00' },
      { weekday: 2, start: '09:00', end: '10:00' },
    ])).toBeNull();
  });
});

describe('validatePackage — "gồm gì" (docs/28 §2.5, BR-42/43)', () => {
  const base = { name: 'A', price: '1000', duration: '60', deposit: '30' };

  it('keeps old-style packages valid: blank fields mean "not noted"', () => {
    const r = validatePackage(base);
    expect(r.ok).toBe(true);
    expect(r.ok && r.value.includes).toEqual({
      categoryId: null,
      photoCount: null,
      locationCount: null,
      deliveryDays: null,
      extras: [],
    });
  });

  it('parses counts, category and extras (one per line, blanks dropped)', () => {
    const r = validatePackage({
      ...base,
      categoryId: '3',
      photoCount: '30',
      locationCount: '1',
      deliveryDays: '0',
      extras: 'Tặng 1 ảnh in\n\n  Trang phục 2 bộ ',
    });
    expect(r.ok && r.value.includes).toEqual({
      categoryId: 3,
      photoCount: 30,
      locationCount: 1,
      deliveryDays: 0,
      extras: ['Tặng 1 ảnh in', 'Trang phục 2 bộ'],
    });
  });

  it('reports errors on the right field and never allows 0 photos', () => {
    const r = validatePackage({ ...base, photoCount: '0', locationCount: '6', deliveryDays: '61', extras: 'gọi 0901 234 567' });
    expect(r.ok).toBe(false);
    expect(!r.ok && Object.keys(r.errors).sort()).toEqual(['deliveryDays', 'extras', 'locationCount', 'photoCount']);
  });
});

describe('validatePackage — mô tả + đang nhận đặt (M13)', () => {
  const base = { name: 'A', price: '1000', duration: '60', deposit: '30' };

  it('defaults to active with empty description, trims description', () => {
    const r = validatePackage({ ...base, description: '  Chụp ngoại cảnh  ' });
    expect(r.ok && r.value).toMatchObject({ description: 'Chụp ngoại cảnh', active: true });
    const off = validatePackage({ ...base, active: false });
    expect(off.ok && off.value).toMatchObject({ description: '', active: false });
  });

  it('allows 500 characters and rejects 501', () => {
    expect(validatePackage({ ...base, description: 'a'.repeat(500) }).ok).toBe(true);
    const r = validatePackage({ ...base, description: 'a'.repeat(501) });
    expect(!r.ok && Object.keys(r.errors)).toEqual(['description']);
  });
});
