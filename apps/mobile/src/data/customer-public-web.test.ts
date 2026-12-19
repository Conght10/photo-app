import {
  APP_URL_MISSING,
  fetchPhotographerPage,
  fetchSlots,
  type PublicApi,
} from './customer-public-web';

const PKG = '22222222-2222-4222-8222-222222222222';

function api(
  routes: Record<string, { status: number; body: unknown }>,
): PublicApi & { urls: string[] } {
  const urls: string[] = [];
  return {
    baseUrl: 'https://x.test',
    urls,
    fetch: async (url) => {
      urls.push(url);
      const path = url.replace('https://x.test', '');
      const r = routes[path];
      if (!r) throw new Error('offline');
      return { status: r.status, json: async () => r.body };
    },
  };
}

const profile = {
  kind: 'profile',
  profile: {
    slug: 'minh-anh',
    displayName: 'Minh Anh',
    bio: null,
    timezone: 'Asia/Ho_Chi_Minh',
    cancelPolicy: null,
    tagline: 'Chân dung',
    coverImageUrl: 'https://img/c.webp',
    avatarImageUrl: null,
    regions: [{ id: 1, slug: 'ha-noi', name: 'Hà Nội', isPrimary: true }],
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
  },
};

describe('fetchPhotographerPage', () => {
  it('maps the web profile to PhotographerPage', async () => {
    const r = await fetchPhotographerPage(
      api({ '/api/public/profile/minh-anh': { status: 200, body: profile } }),
      'minh-anh',
      async () => true,
    );
    expect(r.ok && r.value).toMatchObject({
      slug: 'minh-anh',
      tagline: 'Chân dung',
      coverUrl: 'https://img/c.webp',
      holdHours: null,
      minNoticeHours: null,
      isSelf: true,
      rating: { score: null, count: 0 },
      regions: [{ id: 1, name: 'Hà Nội', isPrimary: true }],
      packages: [{ id: PKG, includes: { photoCount: 20, extras: [] } }],
    });
  });

  it('follows one slug redirect, maps 404 and network errors', async () => {
    const routes = {
      '/api/public/profile/old-slug': { status: 200, body: { kind: 'redirect', slug: 'minh-anh' } },
      '/api/public/profile/minh-anh': { status: 200, body: profile },
      '/api/public/profile/gone': { status: 404, body: { error: { code: 'NOT_FOUND' } } },
      '/api/public/profile/busy': { status: 429, body: { error: { code: 'RATE_LIMITED' } } },
      '/api/public/profile/boom': { status: 500, body: { error: { code: 'INTERNAL' } } },
    };
    const a = api(routes);
    expect((await fetchPhotographerPage(a, 'old-slug', async () => false)).ok).toBe(true);
    expect(await fetchPhotographerPage(a, 'gone', async () => false)).toEqual({
      ok: false,
      error: 'NOT_FOUND',
    });
    expect(await fetchPhotographerPage(a, 'busy', async () => false)).toEqual({
      ok: false,
      error: 'RATE_LIMITED',
    });
    expect(await fetchPhotographerPage(a, 'boom', async () => false)).toEqual({
      ok: false,
      error: 'NETWORK',
    });
    expect(await fetchPhotographerPage(a, 'offline-one', async () => false)).toEqual({
      ok: false,
      error: 'NETWORK',
    });
    expect(await fetchPhotographerPage(a, 'Bad Slug!', async () => false)).toEqual({
      ok: false,
      error: 'NOT_FOUND',
    });
  });
});

describe('fetchSlots', () => {
  const q = { slug: 'minh-anh', packageId: PKG, from: '2026-12-21', to: '2026-12-23' };
  it('fills the requested range and keeps server slots', async () => {
    const a = api({
      [`/api/public/slots?slug=minh-anh&packageId=${PKG}&from=2026-12-21&to=2026-12-23`]: {
        status: 200,
        body: {
          timeZone: 'Asia/Ho_Chi_Minh',
          packageId: PKG,
          days: [{ date: '2026-12-22', slots: ['2026-12-22T02:00:00.000Z'] }],
        },
      },
    });
    const r = await fetchSlots(a, q);
    expect(r).toEqual({
      ok: true,
      value: {
        timeZone: 'Asia/Ho_Chi_Minh',
        slots: {
          '2026-12-21': [],
          '2026-12-22': ['2026-12-22T02:00:00.000Z'],
          '2026-12-23': [],
        },
        daysOff: null,
      },
    });
  });
  it('invalid range → VALIDATION; offline → NETWORK', async () => {
    expect(await fetchSlots(api({}), { ...q, from: '2026-12-25' })).toEqual({
      ok: false,
      error: 'VALIDATION',
    });
    expect(await fetchSlots(api({}), q)).toEqual({ ok: false, error: 'NETWORK' });
  });
  it('missing base URL → NETWORK with APP_URL_MISSING, no fetch', async () => {
    const a = {
      baseUrl: null,
      fetch: async () => {
        throw new Error('should not fetch');
      },
    };
    const miss = { ok: false, error: 'NETWORK', detail: APP_URL_MISSING };
    expect(await fetchPhotographerPage(a, 'minh-anh', async () => false)).toEqual(miss);
    expect(await fetchSlots(a, q)).toEqual(miss);
  });
});
