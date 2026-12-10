import { describe, expect, it } from 'vitest';
import { BOOKING_STATUSES, canTransition, isOccupying } from './booking-status';

describe('booking status transitions', () => {
  it('allows the documented transitions', () => {
    expect(canTransition('awaiting_deposit', 'confirmed', 'owner')).toBe(true);
    expect(canTransition('awaiting_deposit', 'expired', 'system')).toBe(true);
    expect(canTransition('confirmed', 'no_show', 'owner')).toBe(true);
    expect(canTransition('pending_confirmation', 'cancelled', 'owner')).toBe(true);
  });

  it('rejects everything else', () => {
    expect(canTransition('awaiting_deposit', 'expired', 'owner')).toBe(false);
    expect(canTransition('confirmed', 'awaiting_deposit', 'owner')).toBe(false);
    expect(canTransition('completed', 'cancelled', 'owner')).toBe(false);
    expect(canTransition('expired', 'confirmed', 'owner')).toBe(false);
    for (const s of BOOKING_STATUSES) expect(canTransition(s, s, 'owner')).toBe(false);
  });

  it('marks occupying statuses', () => {
    expect(BOOKING_STATUSES.filter(isOccupying)).toEqual([
      'awaiting_deposit',
      'pending_confirmation',
      'confirmed',
    ]);
  });
});
