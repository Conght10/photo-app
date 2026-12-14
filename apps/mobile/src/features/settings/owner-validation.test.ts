import { validateAvailability, validatePackage } from './owner-validation';

describe('owner management validation', () => {
  it('accepts the package boundary limits and integer VND', () => {
    expect(validatePackage({ name: 'A'.repeat(80), price: '1000000000', duration: '960', deposit: '100' }).ok).toBe(true);
    expect(validatePackage({ name: ' ', price: '1.5', duration: '14', deposit: '101' }).ok).toBe(false);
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
