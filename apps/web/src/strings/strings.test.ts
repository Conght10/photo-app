import { BOOKING_STATUSES } from '@shotbook/shared';
import { describe, expect, it } from 'vitest';
import { bookingErrorText, bookingStrings } from './booking';
import { notFoundStrings } from './not-found';
import { paymentStrings } from './payment';
import { profileStrings } from './profile';

describe('Vietnamese screen strings', () => {
  it('has a status message for every booking status', () => {
    for (const status of BOOKING_STATUSES) expect(paymentStrings.status[status]).toBeTruthy();
    expect(paymentStrings.status.awaiting_claimed).toBeTruthy();
  });

  it('never tells a no-deposit booking that the customer paid', () => {
    expect(paymentStrings.status.pending_confirmation).not.toMatch(/chuyển khoản/);
  });

  it('maps every booking API error to a message, with a safe fallback', () => {
    for (const code of ['SLOT_TAKEN', 'HOLD_LIMIT', 'TOO_SOON', 'CAPTCHA', 'RATE_LIMITED'])
      expect(bookingErrorText(code)).not.toBe(bookingErrorText(null));
    expect(bookingErrorText('INTERNAL')).toBe(bookingErrorText(null));
    expect(Object.keys(profileStrings).length).toBeGreaterThan(0);
    expect(Object.keys(bookingStrings).length).toBeGreaterThan(0);
    expect(Object.keys(notFoundStrings).length).toBe(3);
  });
});
