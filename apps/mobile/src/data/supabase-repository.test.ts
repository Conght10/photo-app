import type { Db } from '@/lib/supabase';
import { createSupabaseRepository } from './supabase-repository';

const BID = '22222222-2222-4222-8222-222222222222';
const UID = '11111111-1111-4111-8111-111111111111';

const status = (over: Record<string, unknown> = {}) => ({
  ok: true,
  enabled: true,
  isListed: false,
  state: 'paused',
  blockedReasons: ['SAMPLES_MIN', 'VERIFIED'],
  checklist: [
    { code: 'PROFILE_ACTIVE', ok: true },
    { code: 'SAMPLES_MIN', ok: false },
    { code: 'VERIFIED', ok: false },
  ],
  completeness: { done: 5, total: 8 },
  approvedSamples: 2,
  needed: { samples: 6 },
  ...over,
});

function fake(responses: Record<string, unknown>) {
  const calls: { fn: string; args: Record<string, unknown> }[] = [];
  const writes: { table: string; op: string; row: Record<string, unknown> }[] = [];
  const db = {
    rpc: async (fn: string, args: Record<string, unknown>) => {
      calls.push({ fn, args });
      if (!(fn in responses)) throw new Error('network down');
      return { data: responses[fn], error: null };
    },
    auth: { getSession: async () => ({ data: { session: { user: { id: UID } } } }) },
    from: (table: string) => ({
      update: (row: Record<string, unknown>) => {
        writes.push({ table, op: 'update', row });
        return { eq: () => ({ select: async () => ({ data: [{ id: 'x' }], error: null }) }) };
      },
      insert: (row: Record<string, unknown>) => {
        writes.push({ table, op: 'insert', row });
        return { select: async () => ({ data: [{ id: 'x' }], error: null }) };
      },
    }),
  } as unknown as Db;
  return { repo: createSupabaseRepository(db), calls, writes };
}

describe('Supabase owner repository › Khám phá (M14)', () => {
  it('getDiscoveryStatus maps owner_get_discovery_status incl. checklist', async () => {
    const { repo, calls } = fake({ owner_get_discovery_status: status() });
    const r = await repo.getDiscoveryStatus();
    expect(calls[0]?.fn).toBe('owner_get_discovery_status');
    expect(r).toEqual({
      ok: true,
      value: {
        enabled: true,
        isListed: false,
        state: 'paused',
        blockedReasons: ['SAMPLES_MIN', 'VERIFIED'],
        checklist: [
          { code: 'PROFILE_ACTIVE', ok: true },
          { code: 'SAMPLES_MIN', ok: false },
          { code: 'VERIFIED', ok: false },
        ],
        completeness: { done: 5, total: 8 },
        approvedSamples: 2,
        neededSamples: 6,
      },
    });
  });

  it('setDiscovery calls owner_set_discovery(p_enabled) then re-reads full status', async () => {
    const { repo, calls } = fake({
      owner_set_discovery: { ok: true, isListed: true, state: 'live', blockedReasons: [] },
      owner_get_discovery_status: status({ isListed: true, state: 'live', blockedReasons: [] }),
    });
    const r = await repo.setDiscovery(true);
    expect(calls.map((c) => c.fn)).toEqual(['owner_set_discovery', 'owner_get_discovery_status']);
    expect(calls[0]?.args).toEqual({ p_enabled: true });
    expect(r).toMatchObject({ ok: true, value: { isListed: true, state: 'live' } });
  });

  it('setDiscovery surfaces FORBIDDEN for a locked owner and does not re-read', async () => {
    const { repo, calls } = fake({ owner_set_discovery: { ok: false, error: 'FORBIDDEN' } });
    expect(await repo.setDiscovery(true)).toEqual({ ok: false, error: 'FORBIDDEN' });
    expect(calls).toHaveLength(1);
  });

  it('malformed status → NETWORK; network failure → NETWORK', async () => {
    expect(await fake({ owner_get_discovery_status: { ok: true, enabled: 'x' } }).repo.getDiscoveryStatus()).toEqual({ ok: false, error: 'NETWORK' });
    expect(await fake({}).repo.getDiscoveryStatus()).toEqual({ ok: false, error: 'NETWORK' });
  });
});

describe('Supabase owner repository › duyệt lịch (BR-80..81)', () => {
  it('approveBooking = owner_set_booking_status → awaiting_deposit', async () => {
    const { repo, calls } = fake({ owner_set_booking_status: { ok: true, status: 'awaiting_deposit', holdExpiresAt: '2026-12-22T00:00:00Z' } });
    expect(await repo.approveBooking(BID)).toEqual({ ok: true, value: undefined });
    expect(calls[0]).toEqual({
      fn: 'owner_set_booking_status',
      args: { p_booking_id: BID, p_to: 'awaiting_deposit' },
    });
  });
  it('maps INVALID_TRANSITION (approval expired / already decided)', async () => {
    const { repo } = fake({ owner_set_booking_status: { ok: false, error: 'INVALID_TRANSITION' } });
    expect(await repo.approveBooking(BID)).toEqual({ ok: false, error: 'INVALID_TRANSITION' });
  });
  it('reject = setBookingStatus(cancelled)', async () => {
    const { repo, calls } = fake({ owner_set_booking_status: { ok: true, status: 'cancelled' } });
    await repo.setBookingStatus(BID, 'cancelled', { note: 'Kín lịch' });
    expect(calls[0]?.args).toMatchObject({ p_to: 'cancelled', p_note: 'Kín lịch' });
  });
});

describe('Supabase owner repository › requires_approval / allow_trusted_direct', () => {
  const base = { name: 'Chân dung', priceVnd: 1_000_000, durationMin: 60 };
  it('writes requires_approval only when the deposit is > 0 (BR-16)', async () => {
    const a = fake({});
    await a.repo.savePackage({ ...base, depositPercent: 30, requiresApproval: true });
    expect(a.writes[0]?.row).toMatchObject({ requires_approval: true, deposit_percent: 30 });
    const b = fake({});
    await b.repo.savePackage({ ...base, depositPercent: 0, requiresApproval: true });
    expect(b.writes[0]?.row).toMatchObject({ requires_approval: false });
    const c = fake({});
    await c.repo.savePackage({ ...base, depositPercent: 30 });
    expect(c.writes[0]?.row).not.toHaveProperty('requires_approval');
  });
  it('setTrustedDirect writes profiles.allow_trusted_direct', async () => {
    const { repo, writes } = fake({});
    expect(await repo.setTrustedDirect(false)).toEqual({ ok: true, value: undefined });
    expect(writes[0]).toMatchObject({ table: 'profiles', row: { allow_trusted_direct: false } });
  });
});
