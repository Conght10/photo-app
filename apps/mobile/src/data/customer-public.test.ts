import { fetchPhotographerPage, fetchSlots, type PublicReads } from './customer-public';
import { NETWORK, failureOf } from './customer-mappers';

const PKG = '22222222-2222-4222-8222-222222222222';
const MEDIA = '33333333-3333-4333-8333-333333333333';

function reads(
  routes: Record<string, unknown>,
  now = new Date('2026-12-19T03:00:00.000Z'),
): PublicReads & { calls: { fn: string; args: Record<string, unknown> }[] } {
  const calls: { fn: string; args: Record<string, unknown> }[] = [];
  return {
    calls,
    now: () => now,
    mediaUrl: (p) => `https://cdn.test/portfolio-public/${p}`,
    rpc: async (fn, args, parse) => {
      calls.push({ fn, args });
      const key = `${fn}:${String(args.p_slug)}`;
      if (!(key in routes)) return NETWORK;
      return parse(routes[key]);
    },
  };
}

const media = (kind: string) => ({
  id: MEDIA,
  paths: { w480: `${kind}/w480.webp`, w1080: `${kind}/w1080.webp`, w1920: `${kind}/w1920.webp` },
});

const profile = {
  ok: true,
  profile: {
    slug: 'minh-anh',
    displayName: 'Minh Anh',
    bio: null,
    timezone: 'Asia/Ho_Chi_Minh',
    holdHours: 24,
    minNoticeHours: 12,
    tagline: 'Chân dung',
    cover: media('cover'),
    regions: [{ id: 1, slug: 'ha-noi', name: 'Hà Nội', isPrimary: true }],
  },
  packages: [
    {
      id: PKG,
      name: 'Gói A',
      description: null,
      priceVnd: 1_000_000,
      durationMin: 60,
      depositPercent: 30,
      depositVnd: 300_000,
      includes: { photoCount: 20 },
    },
  ],
};

describe('fetchPhotographerPage', () => {
  it('maps the RPC to PhotographerPage with real holdHours/minNoticeHours and media URLs', async () => {
    const r = await fetchPhotographerPage(
      reads({ 'customer_get_photographer_page:minh-anh': profile }),
      'minh-anh',
      async () => true,
    );
    expect(r.ok && r.value).toMatchObject({
      slug: 'minh-anh',
      tagline: 'Chân dung',
      holdHours: 24,
      minNoticeHours: 12,
      coverUrl: 'https://cdn.test/portfolio-public/cover/w1080.webp',
      avatarUrl: null,
      isSelf: true,
      cancelPolicy: null,
      rating: { score: null, count: 0 },
      regions: [{ id: 1, name: 'Hà Nội', isPrimary: true }],
      packages: [{ id: PKG, includes: { photoCount: 20, extras: [] } }],
    });
  });

  it('follows one slug redirect, maps errors', async () => {
    const a = reads({
      'customer_get_photographer_page:old-slug': { ok: true, redirectTo: 'minh-anh' },
      'customer_get_photographer_page:minh-anh': profile,
      'customer_get_photographer_page:loop': { ok: true, redirectTo: 'loop2' },
      'customer_get_photographer_page:loop2': { ok: true, redirectTo: 'loop' },
      'customer_get_photographer_page:gone': { ok: false, error: 'NOT_FOUND' },
      'customer_get_photographer_page:busy': { ok: false, error: 'RATE_LIMITED', retryAfterSec: 60 },
      'customer_get_photographer_page:boom': { ok: false, error: 'INTERNAL' },
      'customer_get_photographer_page:bad': { ok: true, profile: {} },
    });
    expect((await fetchPhotographerPage(a, 'old-slug', async () => false)).ok).toBe(true);
    expect(await fetchPhotographerPage(a, 'loop', async () => false)).toEqual({
      ok: false,
      error: 'NOT_FOUND',
    });
    expect(await fetchPhotographerPage(a, 'gone', async () => false)).toEqual({
      ok: false,
      error: 'NOT_FOUND',
    });
    expect(await fetchPhotographerPage(a, 'busy', async () => false)).toEqual(
      failureOf({ ok: false, error: 'RATE_LIMITED', retryAfterSec: 60 }),
    );
    expect(await fetchPhotographerPage(a, 'boom', async () => false)).toEqual(NETWORK);
    expect(await fetchPhotographerPage(a, 'bad', async () => false)).toEqual(NETWORK);
    expect(await fetchPhotographerPage(a, 'offline-one', async () => false)).toEqual(NETWORK);
    expect(await fetchPhotographerPage(a, 'Bad Slug!', async () => false)).toEqual({
      ok: false,
      error: 'NOT_FOUND',
    });
  });
});

describe('fetchSlots', () => {
  const q = { slug: 'minh-anh', packageId: PKG, from: '2026-12-21', to: '2026-12-23' } as const;
  // 2026-12-21 = thứ Hai. Quy tắc 08:00–12:00 các ngày T2..T4 (giờ VN = UTC+7).
  const data = {
    ok: true,
    timeZone: 'Asia/Ho_Chi_Minh',
    bufferMin: 0,
    minNoticeHours: 12,
    holdHours: 24,
    serverNow: '2026-12-19T03:00:00.000Z',
    rules: [1, 2, 3].map((weekday) => ({ weekday, startTime: '08:00', endTime: '12:00' })),
    timeOff: [],
    // Ngày 22 kín khách (busy cả buổi), ngày 23 nghỉ.
    busy: [{ startsAt: '2026-12-22T01:00:00.000Z', endsAt: '2026-12-22T05:00:00.000Z' }],
    daysOff: ['2026-12-23'],
    packages: [{ id: PKG, durationMin: 60 }],
  };

  it('computes slots on device and passes server daysOff distinct from busy', async () => {
    const a = reads({ 'customer_get_slots_data:minh-anh': data });
    const r = await fetchSlots(a, q);
    if (!r.ok) throw new Error(r.error);
    expect(a.calls[0]).toEqual({
      fn: 'customer_get_slots_data',
      args: { p_slug: 'minh-anh', p_from: '2026-12-21', p_to: '2026-12-23' },
    });
    expect(r.value.timeZone).toBe('Asia/Ho_Chi_Minh');
    expect(r.value.daysOff).toEqual(['2026-12-23']);
    expect(r.value.slots['2026-12-21']?.[0]).toBe('2026-12-21T01:00:00.000Z');
    expect(r.value.slots['2026-12-21']).toHaveLength(7);
    expect(r.value.slots['2026-12-22']).toEqual([]); // kín, không phải ngày nghỉ
  });

  it('unknown package → NOT_FOUND; invalid range → VALIDATION; errors map', async () => {
    const a = reads({
      'customer_get_slots_data:minh-anh': { ...data, packages: [] },
      'customer_get_slots_data:gone': { ok: false, error: 'NOT_FOUND' },
    });
    expect(await fetchSlots(a, q)).toEqual({ ok: false, error: 'NOT_FOUND' });
    expect(await fetchSlots(a, { ...q, slug: 'gone' })).toEqual({ ok: false, error: 'NOT_FOUND' });
    expect(await fetchSlots(a, { ...q, from: '2026-12-25' })).toEqual({
      ok: false,
      error: 'VALIDATION',
    });
    expect(await fetchSlots(reads({}), q)).toEqual(NETWORK);
  });
});
