import { describe, expect, it } from 'vitest';
import { canReschedule, checkReschedule } from './reschedule';

const booking = { startsAt: '2027-01-05T02:00:00.000Z', endsAt: '2027-01-05T04:00:00.000Z' };
const now = Date.parse('2027-01-01T00:00:00.000Z');

describe('canReschedule (BF-07)', () => {
  it('only for bookings that still occupy time', () => {
    expect(canReschedule('awaiting_deposit')).toBe(true);
    expect(canReschedule('pending_confirmation')).toBe(true);
    expect(canReschedule('confirmed')).toBe(true);
    expect(canReschedule('completed')).toBe(false);
    expect(canReschedule('cancelled')).toBe(false);
    expect(canReschedule('no_show')).toBe(false);
  });
});

describe('checkReschedule (BF-07)', () => {
  it('keeps the duration', () => {
    expect(checkReschedule(booking, Date.parse('2027-01-06T07:30:00.000Z'), now)).toEqual({
      ok: true,
      startsAt: '2027-01-06T07:30:00.000Z',
      endsAt: '2027-01-06T09:30:00.000Z',
    });
  });

  it('rejects the same time, the past and beyond 180 days', () => {
    expect(checkReschedule(booking, Date.parse(booking.startsAt), now)).toEqual({
      ok: false,
      reason: 'UNCHANGED',
    });
    expect(checkReschedule(booking, now - 1, now)).toEqual({ ok: false, reason: 'PAST' });
    expect(checkReschedule(booking, now + 181 * 24 * 3600 * 1000, now)).toEqual({
      ok: false,
      reason: 'TOO_FAR',
    });
  });
});
