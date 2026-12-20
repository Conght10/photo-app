import { describe, expect, it, vi } from 'vitest';
import type { Rpc } from './postgrest';
import {
  claimPaid,
  createBooking,
  getBooking,
  getProfile,
  getPublicMedia,
  getSlots,
  PRIVACY_VERSION,
  type PublicDeps,
} from './public-service';

const TOKEN = 'abcdefghijklmnopqrstuvwxyz012345';
const PKG = '00000000-0000-4000-8000-000000000001';
// T5 10/12/2026 07:00 giờ VN
const NOW = new Date('2026-12-10T00:00:00Z');

function makeDeps(
  handlers: Record<string, (args: Record<string, unknown>) => unknown>,
  opts: {
    captcha?: boolean;
    limited?: string[];
  } = {},
) {
  const rpc = vi.fn<Rpc>(async (fn, args) => {
    const h = handlers[fn];
    if (!h) throw new Error(`unexpected rpc ${fn}`);
    return h(args);
  });
  const limit = vi.fn(async (name: string) => !(opts.limited ?? []).includes(name));
  const deps: PublicDeps = {
    rpc,
    storagePublicUrl: 'https://example.supabase.co/storage/v1/object/public',
    verifyCaptcha: vi.fn(async () => opts.captcha ?? true),
    limit,
    now: () => NOW,
  };
  return { deps, rpc, limit };
}

const validBody = {
  slug: 'nguyen-an',
  packageId: PKG,
  startsAt: '2026-12-12T02:00:00Z',
  client: { name: ' Trần Bảo ', phone: '0912 345 678' },
  privacyAck: true,
  turnstileToken: 'tok',
};

const profileRpc = {
  ok: true,
  profile: {
    slug: 'nguyen-an',
    displayName: 'Nguyễn An',
    bio: null,
    avatarUrl: null,
    timezone: 'Asia/Ho_Chi_Minh',
    cancelPolicy: null,
    acceptsDeposit: true,
  },
  packages: [
    {
      id: PKG,
      name: 'Chân dung',
      description: null,
      priceVnd: 1_500_000,
      durationMin: 120,
      depositPercent: 30,
      depositVnd: 450_000,
    },
  ],
};

describe('createBooking (POST /api/public/bookings)', () => {
  it('rejects malformed, oversized or unacknowledged input with VALIDATION', async () => {
    const { deps, rpc } = makeDeps({});
    for (const body of [
      undefined,
      {},
      { ...validBody, privacyAck: false },
      { ...validBody, client: { ...validBody.client, name: 'x'.repeat(81) } },
      { ...validBody, client: { ...validBody.client, phone: '123' } },
      { ...validBody, note: 'x'.repeat(1001) },
    ])
      expect(await createBooking(deps, body, '1.2.3.4')).toEqual({ ok: false, code: 'VALIDATION' });
    expect(rpc).not.toHaveBeenCalled();
  });

  it('fails CAPTCHA before touching rate limits or the database', async () => {
    const { deps, rpc, limit } = makeDeps({}, { captcha: false });
    expect(await createBooking(deps, validBody, '1.2.3.4')).toEqual({ ok: false, code: 'CAPTCHA' });
    expect(limit).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });

  it('T1: limits by IP and by phone (E.164)', async () => {
    const byIp = makeDeps({}, { limited: ['bookingIp'] });
    expect(await createBooking(byIp.deps, validBody, '1.2.3.4')).toEqual({
      ok: false,
      code: 'RATE_LIMITED',
    });
    const byPhone = makeDeps({}, { limited: ['bookingPhone'] });
    expect(await createBooking(byPhone.deps, validBody, '1.2.3.4')).toEqual({
      ok: false,
      code: 'RATE_LIMITED',
    });
    expect(byPhone.limit).toHaveBeenCalledWith('bookingPhone', '+84912345678');
    expect(byPhone.rpc).not.toHaveBeenCalled();
  });

  it('BR-01: never forwards a price; normalizes phone and records privacy version', async () => {
    const { deps, rpc } = makeDeps({
      public_create_booking: () => ({ ok: true, publicToken: TOKEN, status: 'awaiting_deposit' }),
    });
    const r = await createBooking(deps, { ...validBody, totalVnd: 1, depositVnd: 1 }, '1.2.3.4');
    expect(r).toEqual({
      ok: true,
      status: 201,
      data: { publicToken: TOKEN, status: 'awaiting_deposit' },
    });
    const args = rpc.mock.calls[0]?.[1] ?? {};
    expect(JSON.stringify(args)).not.toMatch(/Vnd/);
    expect(args).toMatchObject({
      p_client: { name: 'Trần Bảo', phone: '+84912345678' },
      p_privacy_version: PRIVACY_VERSION,
    });
  });

  it('maps RPC business errors to stable codes and unknown ones to INTERNAL', async () => {
    for (const [error, code] of [
      ['SLOT_TAKEN', 'SLOT_TAKEN'],
      ['HOLD_LIMIT', 'HOLD_LIMIT'],
      ['TOO_SOON', 'TOO_SOON'],
      ['NOT_FOUND', 'NOT_FOUND'],
      ['SOMETHING_ELSE', 'INTERNAL'],
    ] as const) {
      const { deps } = makeDeps({ public_create_booking: () => ({ ok: false, error }) });
      expect(await createBooking(deps, validBody, 'ip')).toEqual({ ok: false, code });
    }
  });
});

describe('getBooking (GET /api/public/bookings/:token)', () => {
  const full = {
    ok: true,
    booking: {
      status: 'awaiting_deposit',
      holdExpiresAt: '2026-12-10T06:00:00Z',
      clientClaimedPaid: false,
      packageName: 'Chân dung',
      startsAt: '2026-12-12T02:00:00Z',
      endsAt: '2026-12-12T04:00:00Z',
      location: null,
      totalVnd: 1_500_000,
      depositVnd: 450_000,
      depositCode: 'SB7K2M9Q',
      photographer: { displayName: 'Nguyễn An', phone: '+84900000000', cancelPolicy: null },
      payment: { bankBin: '970436', accountNo: '0123456789', accountName: 'NGUYEN AN' },
    },
  };

  it('T8: malformed and unknown tokens both return NOT_FOUND', async () => {
    const { deps, rpc } = makeDeps({
      public_get_booking: () => ({ ok: false, error: 'NOT_FOUND' }),
    });
    expect(await getBooking(deps, 'short')).toEqual({ ok: false, code: 'NOT_FOUND' });
    expect(rpc).not.toHaveBeenCalled();
    expect(await getBooking(deps, TOKEN)).toEqual({ ok: false, code: 'NOT_FOUND' });
  });

  it('builds the VietQR payload server-side and exposes only allow-listed fields', async () => {
    const { deps } = makeDeps({
      public_get_booking: () => ({
        ...full,
        booking: { ...full.booking, clientPhone: '+84911111111', ownerId: 'x' },
      }),
    });
    const r = await getBooking(deps, TOKEN);
    if (!r.ok) throw new Error(r.code);
    expect(r.data.details?.payment).toMatchObject({
      bankShortName: 'Vietcombank',
      accountNo: '0123456789',
    });
    expect(r.data.details?.payment?.qrPayload).toMatch(/^000201/);
    expect(r.data.details?.payment?.qrPayload).toContain('SB7K2M9Q');
    const json = JSON.stringify(r.data);
    expect(json).not.toContain('+84911111111');
    expect(json).not.toContain('ownerId');
  });

  it('omits payment once the booking is no longer awaiting a deposit', async () => {
    const { deps } = makeDeps({
      public_get_booking: () => ({ ...full, booking: { ...full.booking, status: 'confirmed' } }),
    });
    const r = await getBooking(deps, TOKEN);
    expect(r.ok && r.data.details?.payment).toBeNull();
  });

  it('BR-14: summary only after ends_at + 30 days', async () => {
    const { deps } = makeDeps({
      public_get_booking: () => ({
        ok: true,
        booking: {
          status: 'completed',
          packageName: 'Chân dung',
          startsAt: '2026-01-01T02:00:00Z',
          photographer: { displayName: 'Nguyễn An' },
        },
      }),
    });
    expect(await getBooking(deps, TOKEN)).toEqual({
      ok: true,
      data: {
        status: 'completed',
        packageName: 'Chân dung',
        startsAt: '2026-01-01T02:00:00Z',
        photographerName: 'Nguyễn An',
        details: null,
      },
    });
  });
});

describe('claimPaid (BF-03)', () => {
  it('limits per token and maps an expired hold to INVALID_TRANSITION', async () => {
    const limited = makeDeps({}, { limited: ['claimToken'] });
    expect(await claimPaid(limited.deps, TOKEN)).toEqual({ ok: false, code: 'RATE_LIMITED' });
    const expired = makeDeps({
      public_claim_paid: () => ({ ok: false, error: 'INVALID_TRANSITION' }),
    });
    expect(await claimPaid(expired.deps, TOKEN)).toEqual({ ok: false, code: 'INVALID_TRANSITION' });
    const done = makeDeps({ public_claim_paid: () => ({ ok: true, holdExpiresAt: null }) });
    expect(await claimPaid(done.deps, TOKEN)).toEqual({ ok: true, data: { holdExpiresAt: null } });
  });
});

describe('getProfile / getSlots', () => {
  it('fetches the next approved portfolio page with an opaque cursor', async () => {
    const media = {
      id: '00000000-0000-4000-8000-000000000010',
      width: 1600,
      height: 1000,
      paths: { w480: 'x/w480.webp', w1080: 'x/w1080.webp', w1920: 'x/w1920.webp' },
    };
    const { deps, rpc } = makeDeps({
      public_get_media: () => ({ ok: true, items: [media], nextCursor: 24 }),
    });
    const result = await getPublicMedia(deps, 'nguyen-an', 12);
    expect(result.ok && result.data.nextCursor).toBe(24);
    expect(result.ok && result.data.items[0]?.url).toContain('/w1080.webp');
    expect(rpc).toHaveBeenCalledWith('public_get_media', {
      p_slug: 'nguyen-an',
      p_cursor: 12,
      p_limit: 24,
    });
  });

  it('parses approved media additively and maps responsive public URLs', async () => {
    const media = {
      id: '00000000-0000-4000-8000-000000000010',
      width: 1600,
      height: 1000,
      blurhash: 'LKO2?U%2Tw=w]~RBVZRi};RPxuwH',
      paths: {
        w480: '00000000-0000-4000-8000-000000000010/w480.webp',
        w1080: '00000000-0000-4000-8000-000000000010/w1080.webp',
        w1920: '00000000-0000-4000-8000-000000000010/w1920.webp',
      },
    };
    const { deps } = makeDeps({
      public_get_profile: () => ({
        ...profileRpc,
        profile: {
          ...profileRpc.profile,
          cover: media,
          avatar: media,
          regions: [{ id: 1, slug: 'ha-noi', name: 'Hà Nội', isPrimary: true }],
          categories: [],
          styles: [],
        },
        portfolio: [media],
      }),
    });
    const r = await getProfile(deps, 'nguyen-an');
    if (!r.ok || r.data.kind !== 'profile') throw new Error('expected profile');
    expect(r.data.profile.coverImageUrl).toBe(
      'https://example.supabase.co/storage/v1/object/public/portfolio-public/00000000-0000-4000-8000-000000000010/w1920.webp',
    );
    expect(r.data.profile.avatarImageUrl).toContain('/w480.webp');
    expect(r.data.profile.portfolio[0]?.url).toContain('/w1080.webp');
    expect(r.data.profile.regions?.[0]?.name).toBe('Hà Nội');
  });

  it('keeps parsing legacy profile responses without media keys', async () => {
    const { deps } = makeDeps({ public_get_profile: () => profileRpc });
    const r = await getProfile(deps, 'nguyen-an');
    expect(r.ok && r.data.kind === 'profile' && r.data.profile.coverImageUrl).toBeNull();
    expect(r.ok && r.data.kind === 'profile' && r.data.profile.portfolio).toEqual([]);
  });

  it('BF-12: an old slug redirects', async () => {
    const { deps } = makeDeps({
      public_get_profile: () => ({ ok: true, redirectTo: 'studio-an' }),
    });
    expect(await getProfile(deps, 'nguyen-an')).toEqual({
      ok: true,
      data: { kind: 'redirect', slug: 'studio-an' },
    });
  });

  it('rejects a range over 31 days and computes slots around busy times', async () => {
    const { deps, rpc } = makeDeps({
      public_get_profile: () => profileRpc,
      public_get_busy: () => ({
        ok: true,
        timeZone: 'Asia/Ho_Chi_Minh',
        bufferMin: 0,
        minNoticeHours: 0,
        rules: [{ weekday: 6, startTime: '08:00', endTime: '12:00' }],
        timeOff: [],
        busy: [{ startsAt: '2026-12-12T01:00:00Z', endsAt: '2026-12-12T03:00:00Z' }],
      }),
    });
    expect(
      await getSlots(deps, {
        slug: 'nguyen-an',
        packageId: PKG,
        from: '2026-12-10',
        to: '2027-01-30',
      }),
    ).toEqual({ ok: false, code: 'VALIDATION' });

    const r = await getSlots(deps, {
      slug: 'nguyen-an',
      packageId: PKG,
      from: '2026-12-01', // trước hôm nay → kẹp về hôm nay
      to: '2026-12-12',
    });
    if (!r.ok) throw new Error(r.code);
    // T7 12/12: bận 08:00–10:00 giờ VN → còn 10:00 (gói 2 giờ, khung tới 12:00)
    expect(r.data.days.find((d) => d.date === '2026-12-12')?.slots).toEqual([
      '2026-12-12T03:00:00.000Z',
    ]);
    expect(r.data.days[0]?.date).toBe('2026-12-10');
    expect(rpc).toHaveBeenCalledWith('public_get_busy', {
      p_slug: 'nguyen-an',
      p_from: '2026-12-09T17:00:00.000Z',
      p_to: '2026-12-12T17:00:00.000Z',
    });
  });

  it('P6c: slots trả holdHours/minNoticeHours/daysOff khi RPC có; thiếu thì bỏ khoá, giữ holdHours của hồ sơ', async () => {
    const busyBase = { ok: true, timeZone: 'Asia/Ho_Chi_Minh', bufferMin: 0, minNoticeHours: 12, rules: [], timeOff: [], busy: [] };
    const q = { slug: 'nguyen-an', packageId: PKG, from: '2026-12-10', to: '2026-12-12' };
    const full = makeDeps({
      public_get_profile: () => profileRpc,
      public_get_busy: () => ({ ...busyBase, holdHours: 6, daysOff: ['2026-12-11'] }),
    });
    const a = await getSlots(full.deps, q);
    if (!a.ok) throw new Error(a.code);
    expect(a.data).toMatchObject({ holdHours: 6, minNoticeHours: 12, daysOff: ['2026-12-11'] });

    const old = makeDeps({ public_get_profile: () => profileRpc, public_get_busy: () => busyBase });
    const b = await getSlots(old.deps, q);
    if (!b.ok) throw new Error(b.code);
    expect(b.data.minNoticeHours).toBe(12);
    expect('daysOff' in b.data).toBe(false);
    expect('holdHours' in b.data).toBe(false);

    const fromProfile = makeDeps({
      public_get_profile: () => ({ ...profileRpc, profile: { ...profileRpc.profile, holdHours: 4, minNoticeHours: 12 } }),
      public_get_busy: () => busyBase,
    });
    const c = await getSlots(fromProfile.deps, q);
    if (!c.ok) throw new Error(c.code);
    expect(c.data.holdHours).toBe(4);
  });

  it('P6c: hồ sơ giữ holdHours/minNoticeHours khi RPC có', async () => {
    const { deps } = makeDeps({
      public_get_profile: () => ({ ...profileRpc, profile: { ...profileRpc.profile, holdHours: 6, minNoticeHours: 24 } }),
    });
    const r = await getProfile(deps, 'nguyen-an');
    if (!r.ok || r.data.kind !== 'profile') throw new Error('x');
    expect(r.data.profile).toMatchObject({ holdHours: 6, minNoticeHours: 24 });
  });

  it('an unknown package is NOT_FOUND', async () => {
    const { deps } = makeDeps({ public_get_profile: () => profileRpc });
    expect(
      await getSlots(deps, {
        slug: 'nguyen-an',
        packageId: '00000000-0000-4000-8000-000000000999',
        from: '2026-12-10',
        to: '2026-12-12',
      }),
    ).toEqual({ ok: false, code: 'NOT_FOUND' });
  });
});
