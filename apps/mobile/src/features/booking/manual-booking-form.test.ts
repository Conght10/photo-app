import {
  freeStartTimes,
  isWithinAvailability,
  validateManualBooking,
  type ManualBookingValues,
} from './manual-booking-form';
import { parsePositiveVnd } from '@/lib/money-input';

const packages = [
  { id: 'p1', name: 'Chân dung', priceVnd: 1_500_000, durationMin: 120, depositPercent: 30 },
];
const rules = [{ weekday: 4, start: '08:00', end: '11:30' }];

const base: ManualBookingValues = {
  client: { kind: 'existing', id: 'c1' },
  packageId: 'p1',
  customName: '',
  customPrice: '',
  date: '2026-12-10',
  time: '09:00',
  depositState: 'none',
  depositReceived: '',
};

describe('validateManualBooking (M7)', () => {
  it('builds a draft in UTC from Vietnam local time with server-style deposit', () => {
    const r = validateManualBooking(base, packages);
    expect(r).toEqual({
      ok: true,
      draft: {
        client: { kind: 'existing', id: 'c1' },
        packageId: 'p1',
        durationMin: 120,
        packageName: 'Chân dung',
        totalVnd: 1_500_000,
        depositVnd: 450_000,
        paidVnd: 0,
        startsAt: '2026-12-10T02:00:00.000Z',
        endsAt: '2026-12-10T04:00:00.000Z',
      },
    });
  });

  it('normalizes a new client phone and records paid deposit', () => {
    const r = validateManualBooking(
      {
        ...base,
        client: { kind: 'new', name: ' Hà ', phone: '0912 345 678' },
        depositState: 'paid',
        depositReceived: '450.000',
      },
      packages,
    );
    expect(r.ok && r.draft.client).toEqual({ kind: 'new', name: 'Hà', phone: '+84912345678' });
    expect(r.ok && r.draft.paidVnd).toBe(450_000);
  });

  it('reports every invalid field at once and keeps nothing half-built', () => {
    const r = validateManualBooking(
      {
        ...base,
        client: { kind: 'new', name: 'An', phone: '123' },
        packageId: 'custom',
        customName: 'Sự kiện',
        customPrice: '-5',
        time: '9h',
        depositState: 'paid',
        depositReceived: '0',
      },
      packages,
    );
    expect(r.ok).toBe(false);
    expect(!r.ok && Object.keys(r.errors).sort()).toEqual([
      'client',
      'customPrice',
      'depositReceived',
      'time',
    ]);
  });
});

describe('helpers', () => {
  it('parsePositiveVnd accepts formatted input and rejects zero/negative/overflow', () => {
    expect(parsePositiveVnd('1.500.000 ₫')).toBe(1_500_000);
    expect(parsePositiveVnd('0')).toBeNull();
    expect(parsePositiveVnd('-1')).toBeNull();
    expect(parsePositiveVnd('99999999999')).toBeNull();
  });

  it('isWithinAvailability checks the whole session fits one window', () => {
    expect(isWithinAvailability('2026-12-10', '09:00', 120, rules)).toBe(true);
    expect(isWithinAvailability('2026-12-10', '10:00', 120, rules)).toBe(false);
    expect(isWithinAvailability('2026-12-11', '09:00', 60, rules)).toBe(false);
  });
});

describe('double booking (BF-06)', () => {
  // 2026-12-10 (T5) 09:00–11:00 giờ VN
  const taken = {
    clientName: 'Trần Bảo',
    startsAt: '2026-12-10T02:00:00.000Z',
    endsAt: '2026-12-10T04:00:00.000Z',
    status: 'confirmed' as const,
  };

  it('blocks an overlapping occupying booking and names the other client', () => {
    const r = validateManualBooking({ ...base, time: '10:00' }, packages, [taken]);
    expect(r).toEqual({
      ok: false,
      errors: { time: 'Trùng với lịch của Trần Bảo (09:00–11:00).' },
    });
  });

  it('ignores cancelled bookings and back-to-back times', () => {
    const cancelled = { ...taken, status: 'cancelled' as const };
    expect(validateManualBooking({ ...base, time: '10:00' }, packages, [cancelled]).ok).toBe(true);
    expect(validateManualBooking({ ...base, time: '11:00' }, packages, [taken]).ok).toBe(true);
  });

  it('offers only free start times inside availability, skipping the past', () => {
    const wideRules = [{ weekday: 4, start: '08:00', end: '13:00' }];
    const before = Date.parse('2026-12-09T00:00:00Z');
    // 2h package: 08:00 overlaps 09:00 booking; 11:00 is the first free start.
    expect(freeStartTimes('2026-12-10', 120, wideRules, [taken], before)).toEqual(['11:00']);
    const midday = Date.parse('2026-12-10T04:10:00Z'); // 11:10 VN
    expect(freeStartTimes('2026-12-10', 60, wideRules, [], midday)).toEqual(['11:30', '12:00']);
  });
});
