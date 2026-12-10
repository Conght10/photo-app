import type { BookingStatus } from '@shotbook/shared';
import type { OwnerBooking } from './booking-model';
import { summarizeToday } from './today-summary';

function b(startsAt: string, status: BookingStatus, paidVnd = 0): OwnerBooking {
  return {
    id: startsAt,
    clientId: 'c',
    clientName: 'Khách',
    clientPhone: '+84912345678',
    packageName: 'Gói',
    startsAt,
    endsAt: startsAt,
    location: null,
    note: null,
    totalVnd: 1_000_000,
    depositVnd: 300_000,
    paidVnd,
    depositCode: 'SB7K2M9Q',
    publicToken: 'x'.repeat(32),
    status,
    holdExpiresAt: null,
    claimedPaidAt: null,
  };
}

describe('summarizeToday', () => {
  it('counts today sessions by Vietnam calendar day and skips cancelled/expired', () => {
    const r = summarizeToday(
      [
        b('2026-12-10T02:00:00Z', 'confirmed', 300_000),
        b('2026-12-09T17:30:00Z', 'awaiting_deposit'), // 00:30 ngày 10 giờ VN
        b('2026-12-10T05:00:00Z', 'cancelled'),
        b('2026-12-10T18:00:00Z', 'confirmed'), // 01:00 ngày 11 giờ VN
      ],
      '2026-12-10',
    );
    expect(r.sessionsToday).toBe(2);
  });

  it('sums money collected for sessions in the current month only', () => {
    const r = summarizeToday(
      [
        b('2026-12-01T02:00:00Z', 'completed', 1_500_000),
        b('2026-12-20T02:00:00Z', 'confirmed', 450_000),
        b('2026-11-30T02:00:00Z', 'completed', 9_000_000),
      ],
      '2026-12-10',
    );
    expect(r.collectedThisMonthVnd).toBe(1_950_000);
  });
});
