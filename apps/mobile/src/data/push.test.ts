import { routeForPush } from './push';

const ID = '6f1c2d3e-4b5a-4c7d-8e9f-0a1b2c3d4e5f';

describe('routeForPush', () => {
  it('opens the booking for booking-related pushes', () => {
    expect(routeForPush({ kind: 'claimed_paid', bookingId: ID })).toBe(`/booking/${ID}`);
  });

  it('opens bank settings for bank change alerts', () => {
    expect(routeForPush({ kind: 'bank_changed' })).toBe('/bank-account');
  });

  it('ignores anything else, including malformed ids', () => {
    expect(routeForPush({ kind: 'tomorrow_reminder' })).toBeNull();
    expect(routeForPush({ kind: 'claimed_paid', bookingId: '../settings' })).toBeNull();
    expect(routeForPush(null)).toBeNull();
    expect(routeForPush('x')).toBeNull();
  });
});
