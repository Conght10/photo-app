import {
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
