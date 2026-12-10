import { describe, expect, it } from 'vitest';
import { getMockPayment } from './mocks';
import { bookingStrings } from './strings/booking';
import { notFoundStrings } from './strings/not-found';
import { paymentStrings } from './strings/payment';
import { profileStrings } from './strings/profile';

describe('mock payment status mapping', () => {
  it.each([
    'awaiting',
    'awaiting-claimed',
    'pending-confirmation',
    'confirmed',
    'expired',
    'cancelled',
    'completed',
    'no-show',
  ])('maps %s token', (token) => expect(getMockPayment(token)?.status).toBeDefined());
  it('returns no mapping for unknown token', () =>
    expect(getMockPayment('unknown-token')).toBeUndefined());
});

describe('Vietnamese screen strings', () => {
  it('provides content for every public screen', () => {
    expect(Object.keys(profileStrings).length).toBeGreaterThan(0);
    expect(Object.keys(bookingStrings).length).toBeGreaterThan(0);
    expect(Object.keys(paymentStrings.status)).toEqual([
      'awaiting_deposit',
      'pending_confirmation',
      'confirmed',
      'expired',
      'cancelled',
      'completed',
      'no_show',
      'awaiting_claimed',
    ]);
    expect(Object.keys(notFoundStrings).length).toBe(3);
  });
});
