import { createMockCustomerRepository } from './customer-mock';
import { MOCK_SELF_SLUG, MOCK_SLUG } from './customer-mock-data';
import type { CreateBookingInput, CustomerRepository } from './customer-types';

// T7 19/12/2026 10:00 giờ VN. Giờ trống đầu tiên (đặt trước 24 giờ, T2–T7 08:00–11:30): T2 21/12 08:00.
const NOW = new Date('2026-12-19T03:00:00.000Z');
const FIRST_SLOT = '2026-12-21T01:00:00.000Z'; // 08:00 VN
const SECOND_SLOT = '2026-12-21T07:00:00.000Z'; // 14:00 VN

function setup(opts: Parameters<typeof createMockCustomerRepository>[0] = {}) {
  let now = NOW;
  const mock = createMockCustomerRepository({ now: () => now, ...opts });
  return { mock, repo: mock.repo, advance: (ms: number) => (now = new Date(now.getTime() + ms)) };
}

const input = (over: Partial<CreateBookingInput> = {}): CreateBookingInput => ({
  slug: MOCK_SLUG,
  packageId: 'pk-portrait',
  startsAt: FIRST_SLOT,
  contact: { name: 'Trần Thu Lan', phone: '+84912345678' },
  location: '',
  note: '',
  privacyVersion: 'privacy-2026-12',
  clientRequestId: 'req-1',
  ...over,
});

async function signedUp(repo: CustomerRepository, phone: string | null = '+84912345678') {
  const r = await repo.ensureProfile({ displayName: 'Lan', phone, termsVersion: 'terms-2026-12' });
  if (!r.ok) throw new Error('profile');
}

describe('profile (customer_ensure_profile / customer_get_me)', () => {
  it('ACCOUNT_REQUIRED before a profile exists', async () => {
    const { repo } = setup();
    expect(await repo.getMe()).toMatchObject({ ok: false, error: 'ACCOUNT_REQUIRED' });
  });

  it('ensure is idempotent and does not overwrite the name', async () => {
    const { repo } = setup();
    await signedUp(repo);
    const again = await repo.ensureProfile({ displayName: 'Khác', phone: null, termsVersion: 'x' });
    expect(again.ok && again.value.displayName).toBe('Lan');
  });

  it('new accounts start at trust level "new" with progress (BR-78)', async () => {
    const { repo } = setup();
    await signedUp(repo);
    const me = await repo.getMe();
    expect(me.ok && me.value.trust.level).toBe('new');
    expect(me.ok && me.value.trust.progress).toEqual({
      completed: 0,
      distinctOwners: 0,
      accountDays: 0,
    });
  });

  it('rejects a malformed phone', async () => {
    const { repo } = setup();
    expect(
      await repo.ensureProfile({ displayName: 'L', phone: '0912', termsVersion: 't' }),
    ).toMatchObject({
      ok: false,
      error: 'VALIDATION',
    });
  });

  it('updateProfile sets the two notification flags', async () => {
    const { repo } = setup();
    await signedUp(repo);
    const r = await repo.updateProfile({ notifyShootReminders: false });
    expect(r.ok && r.value.notifyShootReminders).toBe(false);
    expect(r.ok && r.value.notifyReviewPrompts).toBe(true);
  });
});

describe('photographer page and slots (BR-02)', () => {
  it('NOT_FOUND for unknown slug; isSelf for own page', async () => {
    const { repo } = setup();
    expect(await repo.getPhotographerPage('khong-co')).toMatchObject({
      ok: false,
      error: 'NOT_FOUND',
    });
    const self = await repo.getPhotographerPage(MOCK_SELF_SLUG);
    expect(self.ok && self.value.isSelf).toBe(true);
  });

  it('respects min notice and marks Sunday as a day off', async () => {
    const { repo } = setup();
    const r = await repo.getSlots({
      slug: MOCK_SLUG,
      packageId: 'pk-portrait',
      from: '2026-12-19',
      to: '2026-12-21',
    });
    if (!r.ok) throw new Error('slots');
    expect(r.value.slots['2026-12-19']).toEqual([]);
    expect(r.value.slots['2026-12-20']).toEqual([]);
    expect(r.value.daysOff).toContain('2026-12-20');
    expect(r.value.slots['2026-12-21']?.[0]).toBe(FIRST_SLOT);
  });
});

describe('customer_create_booking', () => {
  it('requires an account', async () => {
    const { repo } = setup();
    expect(await repo.createBooking(input())).toMatchObject({
      ok: false,
      error: 'ACCOUNT_REQUIRED',
    });
  });

  it('tier new + deposit > 0 → pending_confirmation without a hold (BR-75)', async () => {
    const { repo } = setup();
    await signedUp(repo);
    const r = await repo.createBooking(input());
    expect(r.ok && r.value.status).toBe('pending_confirmation');
    expect(r.ok && r.value.holdExpiresAt).toBeNull();
  });

  it('trusted tier + deposit > 0 → awaiting_deposit with a hold of holdHours (BR-09)', async () => {
    const { repo } = setup({ initialTrust: 'trusted' });
    await signedUp(repo);
    const r = await repo.createBooking(input());
    expect(r.ok && r.value.status).toBe('awaiting_deposit');
    expect(r.ok && r.value.holdExpiresAt).toBe('2026-12-19T09:00:00.000Z');
    expect(r.ok && r.value.serverNow).toBe(NOW.toISOString());
  });

  it('0% deposit package → pending_confirmation even for trusted', async () => {
    const { repo } = setup({ initialTrust: 'trusted' });
    await signedUp(repo);
    const r = await repo.createBooking(input({ packageId: 'pk-trial' }));
    expect(r.ok && r.value.status).toBe('pending_confirmation');
  });

  it('same clientRequestId returns the same booking (no double hold)', async () => {
    const { repo } = setup({ initialTrust: 'trusted' });
    await signedUp(repo);
    const a = await repo.createBooking(input());
    const b = await repo.createBooking(input());
    expect(a.ok && b.ok && a.value.bookingId === b.value.bookingId).toBe(true);
    const list = await repo.listBookings({ scope: 'upcoming' });
    expect(list.ok && list.value.items).toHaveLength(1);
  });

  it('TOO_SOON, SLOT_TAKEN and FORBIDDEN (self)', async () => {
    const { repo } = setup({ initialTrust: 'trusted' });
    await signedUp(repo);
    expect(await repo.createBooking(input({ startsAt: '2026-12-19T08:00:00.000Z' }))).toMatchObject(
      {
        ok: false,
        error: 'TOO_SOON',
      },
    );
    expect(await repo.createBooking(input({ slug: MOCK_SELF_SLUG }))).toMatchObject({
      ok: false,
      error: 'FORBIDDEN',
    });
    await repo.createBooking(input());
    // Giờ chồng lên lịch đã giữ (cùng thợ, 08:00–10:00) nên bị chặn, kể cả khi dùng yêu cầu mới.
    expect(
      await repo.createBooking(
        input({ startsAt: '2026-12-21T01:30:00.000Z', clientRequestId: 'req-2' }),
      ),
    ).toMatchObject({ ok: false });
  });

  it('HOLD_LIMIT per_owner exposes the existing booking id', async () => {
    const { repo } = setup({ initialTrust: 'trusted' });
    await signedUp(repo);
    const first = await repo.createBooking(input());
    const second = await repo.createBooking(
      input({ startsAt: SECOND_SLOT, clientRequestId: 'req-2' }),
    );
    expect(second).toMatchObject({ ok: false, error: 'HOLD_LIMIT', scope: 'per_owner' });
    if (!first.ok || second.ok) throw new Error('unexpected');
    expect(second.existingBookingId).toBe(first.value.bookingId);
  });

  it('tier new is limited to one open booking (HOLD_LIMIT per_account)', async () => {
    const { repo } = setup();
    await signedUp(repo);
    await repo.createBooking(input({ packageId: 'pk-trial' }));
    const r = await repo.createBooking(
      input({ packageId: 'pk-trial', startsAt: SECOND_SLOT, clientRequestId: 'req-2' }),
    );
    expect(r).toMatchObject({ ok: false, error: 'HOLD_LIMIT', scope: 'per_account' });
  });

  it('PHONE_REQUIRED when neither the contact nor the account has a phone (D17)', async () => {
    const { repo } = setup({ initialTrust: 'trusted' });
    await signedUp(repo, null);
    const r = await repo.createBooking(input({ contact: { name: 'Lan' } }));
    expect(r).toMatchObject({ ok: false, error: 'VALIDATION', detail: 'PHONE_REQUIRED' });
  });

  it('accounts younger than 10 minutes are rate limited when enforced', async () => {
    const { repo } = setup({ enforceAccountAge: true });
    await signedUp(repo);
    expect(await repo.createBooking(input())).toMatchObject({
      ok: false,
      error: 'RATE_LIMITED',
      retryAfterSec: 600,
    });
  });
});

describe('payment, claim and expiry (BR-07, BR-08, BR-14)', () => {
  async function heldBooking() {
    const ctx = setup({ initialTrust: 'trusted' });
    await signedUp(ctx.repo);
    const r = await ctx.repo.createBooking(input());
    if (!r.ok) throw new Error('hold');
    return { ...ctx, id: r.value.bookingId };
  }

  it('payment info appears only for awaiting_deposit with a deposit', async () => {
    const { repo, id } = await heldBooking();
    const p = await repo.getBookingPayment(id);
    if (!p.ok) throw new Error('payment');
    expect(p.value.depositVnd).toBe(450_000);
    expect(p.value.depositCode).toMatch(/^SB[2-9A-HJ-NP-Z]{6}$/);
    expect(p.value.clientClaimedPaid).toBe(false);
    expect(await repo.getBookingPayment('unknown')).toMatchObject({
      ok: false,
      error: 'NOT_FOUND',
    });
  });

  it('claimPaid keeps the status (only the photographer confirms) and is idempotent', async () => {
    const { repo, id } = await heldBooking();
    await repo.claimPaid(id);
    await repo.claimPaid(id);
    const detail = await repo.getBooking(id);
    if (!detail.ok) throw new Error('detail');
    expect(detail.value.status).toBe('awaiting_deposit');
    expect(detail.value.clientClaimedPaid).toBe(true);
    expect(detail.value.events.filter((e) => e.kind === 'claimed_paid')).toHaveLength(1);
  });

  it('an expired hold: payment → INVALID_TRANSITION, detail shows expired and hides the deposit code', async () => {
    const { repo, id, advance } = await heldBooking();
    advance(7 * 3_600_000);
    expect(await repo.getBookingPayment(id)).toMatchObject({
      ok: false,
      error: 'INVALID_TRANSITION',
    });
    const detail = await repo.getBooking(id);
    if (!detail.ok) throw new Error('detail');
    expect(detail.value.status).toBe('expired');
    expect(detail.value.depositCode).toBeNull();
    expect(detail.value.photographer.phone).toBeUndefined();
    const past = await repo.listBookings({ scope: 'past' });
    expect(past.ok && past.value.items.map((i) => i.bookingId)).toEqual([id]);
  });

  it('contact info is present while the booking is live (D10)', async () => {
    const { repo, id } = await heldBooking();
    const detail = await repo.getBooking(id);
    expect(detail.ok && detail.value.photographer.phone).toBeDefined();
  });
});

describe('push device', () => {
  it('registers Expo tokens and rejects others', async () => {
    const { repo, mock } = setup();
    await signedUp(repo);
    expect(await repo.registerDevice('nope', 'android')).toMatchObject({
      ok: false,
      error: 'VALIDATION',
    });
    expect((await repo.registerDevice('ExponentPushToken[abc]', 'android')).ok).toBe(true);
    expect(mock.deviceCount()).toBe(1);
    expect((await repo.unregisterDevice('ExponentPushToken[abc]')).ok).toBe(true);
    expect(mock.deviceCount()).toBe(0);
  });
});
