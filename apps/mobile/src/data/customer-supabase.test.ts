import type { Db } from '@/lib/supabase';
import { createSupabaseCustomerRepository } from './customer-supabase';

const ID = '11111111-1111-4111-8111-111111111111';
const NOW = '2026-12-19T10:00:00.000Z';

type RpcCall = { fn: string; args: Record<string, unknown> };

function fakeDb(
  responses: Record<string, { data?: unknown; error?: { code: string } | null }>,
  opts: { user?: { id: string; email: string } | null } = {},
) {
  const calls: RpcCall[] = [];
  const updates: Record<string, unknown>[] = [];
  const user = opts.user === undefined ? { id: ID, email: 'lan@example.com' } : opts.user;
  const db = {
    rpc: async (fn: string, args: Record<string, unknown>) => {
      calls.push({ fn, args });
      const r = responses[fn];
      if (!r) throw new Error('network down');
      return { data: r.data ?? null, error: r.error ?? null };
    },
    auth: { getSession: async () => ({ data: { session: user ? { user } : null } }) },
    from: () => ({
      update: (row: Record<string, unknown>) => {
        updates.push(row);
        const result = responses['update:customer_profiles'];
        return {
          eq: () => ({
            select: async () => ({
              data: result?.error ? null : [{ id: ID }],
              error: result?.error ?? null,
            }),
          }),
        };
      },
    }),
  } as unknown as Db;
  const repo = createSupabaseCustomerRepository(db, {
    publicApi: {
      baseUrl: 'https://x.test',
      fetch: async () => ({ status: 500, json: async () => ({}) }),
    },
    now: () => new Date(NOW),
  });
  return { repo, calls, updates };
}

const me = {
  ok: true,
  id: ID,
  displayName: 'Lan',
  phone: '+84901234567',
  isOwner: false,
  pendingDeletion: false,
  notifyShootReminders: true,
  notifyReviewPrompts: true,
  termsVersion: 'terms-2026-12',
  trust: { level: 'new', completedCount: 0, distinctOwners: 0 },
};

describe('SupabaseCustomerRepository (unit, fake client)', () => {
  it('ensureProfile normalises phone, calls ensure then get_me, adds email', async () => {
    const { repo, calls } = fakeDb({
      customer_ensure_profile: {
        data: {
          ok: true,
          id: ID,
          displayName: 'Lan',
          phone: '+84901234567',
          isOwner: false,
          termsAccepted: true,
        },
      },
      customer_get_me: { data: me },
    });
    const r = await repo.ensureProfile({
      displayName: ' Lan ',
      phone: '0901 234 567',
      termsVersion: 'terms-2026-12',
    });
    expect(r).toMatchObject({ ok: true, value: { id: ID, email: 'lan@example.com' } });
    expect(calls.map((c) => c.fn)).toEqual(['customer_ensure_profile', 'customer_get_me']);
    expect(calls[0]?.args).toMatchObject({
      p_display_name: 'Lan',
      p_phone: '+84901234567',
      p_device_hash: null,
    });
  });

  it('maps PHONE_IN_USE and ACCOUNT_REQUIRED envelopes', async () => {
    const a = fakeDb({
      customer_ensure_profile: {
        data: { ok: false, error: 'ALREADY_EXISTS', detail: 'PHONE_IN_USE' },
      },
    });
    expect(
      await a.repo.ensureProfile({ displayName: 'Lan', phone: null, termsVersion: 't' }),
    ).toEqual({ ok: false, error: 'ALREADY_EXISTS', detail: 'PHONE_IN_USE' });
    const b = fakeDb({ customer_get_me: { data: { ok: false, error: 'ACCOUNT_REQUIRED' } } });
    expect(await b.repo.getMe()).toEqual({ ok: false, error: 'ACCOUNT_REQUIRED' });
  });

  it('transport errors and thrown fetches → NETWORK; 42501 → ACCOUNT_REQUIRED', async () => {
    expect(await fakeDb({ customer_get_me: { error: { code: 'PGRST301' } } }).repo.getMe()).toEqual(
      { ok: false, error: 'NETWORK' },
    );
    expect(await fakeDb({}).repo.getMe()).toEqual({ ok: false, error: 'NETWORK' });
    expect(await fakeDb({ customer_get_me: { error: { code: '42501' } } }).repo.getMe()).toEqual({
      ok: false,
      error: 'ACCOUNT_REQUIRED',
    });
  });

  it('createBooking validates at the boundary (bad phone → PHONE_REQUIRED) and sends snake_case args', async () => {
    const { repo, calls } = fakeDb({
      customer_create_booking: {
        data: {
          ok: true,
          bookingId: ID,
          status: 'awaiting_deposit',
          holdExpiresAt: NOW,
          serverNow: NOW,
        },
      },
    });
    const base = {
      slug: 'minh-anh',
      packageId: ID,
      startsAt: NOW,
      location: '',
      note: 'Ghi chú',
      privacyVersion: 'privacy-2026-12',
      clientRequestId: ID,
    };
    expect(await repo.createBooking({ ...base, contact: { phone: '123' } })).toEqual({
      ok: false,
      error: 'VALIDATION',
      detail: 'PHONE_REQUIRED',
    });
    expect(calls).toHaveLength(0);

    const r = await repo.createBooking({ ...base, contact: { name: 'Lan', phone: '0901234567' } });
    expect(r).toEqual({
      ok: true,
      value: { bookingId: ID, status: 'awaiting_deposit', holdExpiresAt: NOW, serverNow: NOW },
    });
    expect(calls[0]?.args).toMatchObject({
      p_slug: 'minh-anh',
      p_contact: { name: 'Lan', phone: '+84901234567' },
      p_location: null,
      p_note: 'Ghi chú',
      p_client_request_id: ID,
      p_entry: null,
    });
  });

  it('createBooking surfaces HOLD_LIMIT scope and existing booking', async () => {
    const { repo } = fakeDb({
      customer_create_booking: {
        data: { ok: false, error: 'HOLD_LIMIT', scope: 'per_account', existingBookingId: ID },
      },
    });
    const r = await repo.createBooking({
      slug: 'minh-anh',
      packageId: ID,
      startsAt: NOW,
      contact: {},
      location: 'HN',
      note: '',
      privacyVersion: 'p',
      clientRequestId: ID,
    });
    expect(r).toEqual({
      ok: false,
      error: 'HOLD_LIMIT',
      scope: 'per_account',
      existingBookingId: ID,
    });
  });

  it('listBookings decodes the string cursor into the RPC object', async () => {
    const { repo, calls } = fakeDb({
      customer_list_bookings: { data: { ok: true, items: [], nextCursor: null } },
    });
    const cursor = JSON.stringify({ startsAt: NOW, id: ID });
    expect(await repo.listBookings({ scope: 'upcoming', cursor, limit: 10 })).toEqual({
      ok: true,
      value: { items: [], nextCursor: null },
    });
    expect(calls[0]?.args).toEqual({
      p_scope: 'upcoming',
      p_cursor: { startsAt: NOW, id: ID },
      p_limit: 10,
    });
    expect((await repo.listBookings({ scope: 'past', cursor: 'not json' })).ok).toBe(false);
  });

  it('claimPaid maps holdExpiresAt and INVALID_TRANSITION', async () => {
    expect(
      await fakeDb({
        customer_claim_paid: { data: { ok: true, holdExpiresAt: NOW } },
      }).repo.claimPaid(ID),
    ).toEqual({ ok: true, value: { holdExpiresAt: NOW } });
    expect(
      await fakeDb({
        customer_claim_paid: { data: { ok: false, error: 'INVALID_TRANSITION' } },
      }).repo.claimPaid(ID),
    ).toEqual({ ok: false, error: 'INVALID_TRANSITION' });
    expect(await fakeDb({}).repo.claimPaid('nope')).toEqual({ ok: false, error: 'NOT_FOUND' });
  });

  it('registerDevice validates the Expo token and treats ok:true as success', async () => {
    const { repo, calls } = fakeDb({ customer_register_device: { data: { ok: true } } });
    expect((await repo.registerDevice('bad', 'ios')).ok).toBe(false);
    expect(calls).toHaveLength(0);
    expect(await repo.registerDevice('ExponentPushToken[abcdefghij1234]', 'android')).toEqual({
      ok: true,
      value: undefined,
    });
  });

  it('updateProfile only writes granted columns, then re-reads', async () => {
    const { repo, updates } = fakeDb({ customer_get_me: { data: me } });
    const r = await repo.updateProfile({ displayName: ' Lan B ', notifyShootReminders: false });
    expect(r.ok).toBe(true);
    expect(updates).toEqual([{ display_name: 'Lan B', notify_shoot_reminders: false }]);
  });

  it('updateProfile maps unique/check violations and bad input', async () => {
    const dup = fakeDb({ 'update:customer_profiles': { error: { code: '23505' } } });
    expect(await dup.repo.updateProfile({ phone: '0901234567' })).toEqual({
      ok: false,
      error: 'ALREADY_EXISTS',
      detail: 'PHONE_IN_USE',
    });
    const bad = fakeDb({});
    expect(await bad.repo.updateProfile({ phone: 'abc' })).toEqual({
      ok: false,
      error: 'VALIDATION',
      detail: 'PHONE_REQUIRED',
    });
    expect((await bad.repo.updateProfile({ displayName: '  ' })).ok).toBe(false);
    expect(bad.updates).toHaveLength(0);
    const anon = fakeDb({}, { user: null });
    expect(await anon.repo.updateProfile({ displayName: 'x' })).toEqual({
      ok: false,
      error: 'ACCOUNT_REQUIRED',
    });
  });
});
