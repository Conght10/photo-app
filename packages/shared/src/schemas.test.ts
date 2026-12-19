import { describe, expect, it } from 'vitest';
import {
  createBookingRequestSchema,
  customerCreateBookingSchema,
  customerEnsureProfileSchema,
  customerListBookingsSchema,
  ownerGetBookingTrustSchema,
  publicTokenSchema,
  slotsQuerySchema,
  slugSchema,
} from './schemas';

const validBooking = {
  slug: 'nguyen-a',
  packageId: '6f1c2c7e-5b0a-4f7e-9a51-1d2f3e4a5b6c',
  startsAt: '2026-12-21T02:00:00Z',
  client: { name: '  Trần B ', phone: '090 123 4567' },
  privacyAck: true,
  turnstileToken: 'tok',
};

describe('slugSchema', () => {
  it.each(['abc', 'nguyen-a', 'a1b2c3'])('accepts %s', (s) => {
    expect(slugSchema.safeParse(s).success).toBe(true);
  });
  it.each(['ab', '-abc', 'abc-', 'ABC', 'nguyễn', 'a'.repeat(31)])('rejects %s', (s) => {
    expect(slugSchema.safeParse(s).success).toBe(false);
  });
});

describe('createBookingRequestSchema', () => {
  it('normalizes phone and trims name', () => {
    const r = createBookingRequestSchema.parse(validBooking);
    expect(r.client.phone).toBe('+84901234567');
    expect(r.client.name).toBe('Trần B');
  });

  it('requires privacy acknowledgement', () => {
    expect(
      createBookingRequestSchema.safeParse({ ...validBooking, privacyAck: false }).success,
    ).toBe(false);
  });

  it('rejects invalid phone, long note, non-UTC time', () => {
    const bad = [
      { ...validBooking, client: { ...validBooking.client, phone: '123' } },
      { ...validBooking, note: 'x'.repeat(1001) },
      { ...validBooking, startsAt: '2026-12-21T09:00:00+07:00' },
      { ...validBooking, packageId: 'not-a-uuid' },
    ];
    for (const b of bad) expect(createBookingRequestSchema.safeParse(b).success).toBe(false);
  });

  it('ignores unknown fields such as a client-supplied price (BR-01)', () => {
    const r = createBookingRequestSchema.parse({ ...validBooking, totalVnd: 1 });
    expect('totalVnd' in r).toBe(false);
  });
});

describe('slotsQuerySchema', () => {
  const q = {
    slug: 'nguyen-a',
    packageId: validBooking.packageId,
    from: '2026-12-01',
    to: '2026-12-31',
  };
  it('accepts up to 31 days', () => {
    expect(slotsQuerySchema.safeParse(q).success).toBe(true);
  });
  it('rejects longer or inverted ranges', () => {
    expect(slotsQuerySchema.safeParse({ ...q, to: '2027-01-01' }).success).toBe(false);
    expect(slotsQuerySchema.safeParse({ ...q, from: '2026-12-31', to: '2026-12-01' }).success).toBe(
      false,
    );
  });
});

describe('publicTokenSchema', () => {
  it('accepts 32 url-safe chars only', () => {
    expect(publicTokenSchema.safeParse('a'.repeat(32)).success).toBe(true);
    expect(publicTokenSchema.safeParse('A-_9'.repeat(8)).success).toBe(true);
    expect(publicTokenSchema.safeParse('a'.repeat(31)).success).toBe(false);
    expect(publicTokenSchema.safeParse('a+/='.repeat(8)).success).toBe(false);
  });
});

describe('customer schemas (docs/28 §5.3)', () => {
  const base = {
    slug: 'minh-photo',
    packageId: '6f1c2d3e-4b5a-4c7d-8e9f-0a1b2c3d4e5f',
    startsAt: '2026-12-25T02:00:00Z',
  };
  it('customerCreateBookingSchema normalises the phone and defaults contact', () => {
    const ok = customerCreateBookingSchema.parse({
      ...base,
      contact: { phone: '0901234567' },
      entry: 'saved',
    });
    expect(ok.contact.phone).toBe('+84901234567');
    expect(customerCreateBookingSchema.parse(base).contact).toEqual({});
  });
  it('rejects a foreign number as booking contact (PHONE_REQUIRED) and unknown entry', () => {
    expect(
      customerCreateBookingSchema.safeParse({ ...base, contact: { phone: '+14155550123' } })
        .success,
    ).toBe(false);
    expect(customerCreateBookingSchema.safeParse({ ...base, entry: 'ads' }).success).toBe(false);
  });
  it('customerEnsureProfileSchema allows a missing phone but not an invalid one', () => {
    expect(
      customerEnsureProfileSchema.safeParse({ displayName: 'An', termsVersion: 'v1' }).success,
    ).toBe(true);
    expect(
      customerEnsureProfileSchema.safeParse({ displayName: 'An', termsVersion: 'v1', phone: '123' })
        .success,
    ).toBe(false);
    expect(
      customerEnsureProfileSchema.safeParse({ displayName: '  ', termsVersion: 'v1' }).success,
    ).toBe(false);
  });
  it('list/trust inputs are bounded', () => {
    expect(customerListBookingsSchema.parse({ scope: 'past' }).limit).toBe(20);
    expect(customerListBookingsSchema.safeParse({ scope: 'past', limit: 21 }).success).toBe(false);
    expect(ownerGetBookingTrustSchema.safeParse({ bookingIds: [] }).success).toBe(false);
    expect(
      ownerGetBookingTrustSchema.safeParse({ bookingIds: Array(101).fill(base.packageId) }).success,
    ).toBe(false);
  });
});
