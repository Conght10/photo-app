import { describe, expect, it } from 'vitest';
import { countUpcomingBookings, isDeleteConfirmed } from './account-deletion';

describe('account deletion helpers (BF-13)', () => {
  it('accepts XOA in any case and rejects anything else', () => {
    expect(isDeleteConfirmed('XOA')).toBe(true);
    expect(isDeleteConfirmed(' xoa ')).toBe(true);
    expect(isDeleteConfirmed('xoá')).toBe(false);
    expect(isDeleteConfirmed('')).toBe(false);
  });

  it('counts only upcoming bookings that still occupy time', () => {
    const now = Date.parse('2026-12-18T00:00:00.000Z');
    expect(
      countUpcomingBookings(
        [
          { status: 'confirmed', startsAt: '2026-12-20T02:00:00.000Z' },
          { status: 'awaiting_deposit', startsAt: '2026-12-19T02:00:00.000Z' },
          { status: 'confirmed', startsAt: '2026-12-10T02:00:00.000Z' },
          { status: 'cancelled', startsAt: '2026-12-21T02:00:00.000Z' },
          { status: 'completed', startsAt: '2026-12-22T02:00:00.000Z' },
        ],
        now,
      ),
    ).toBe(2);
  });
});
