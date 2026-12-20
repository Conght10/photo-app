import type { CustomerResult } from './customer-types';
import { createSupabaseDiscovery } from './customer-supabase-discovery';

const MEDIA = '33333333-3333-4333-8333-333333333333';
const NOW = new Date('2026-12-21T03:00:00.000Z'); // 10:00 Thứ Hai giờ VN

type Call = { fn: string; args: Record<string, unknown> };

const busyItem = (slug: string, busyAll: boolean) => ({
  slug,
  timeZone: 'Asia/Ho_Chi_Minh',
  bufferMin: 0,
  minNoticeHours: 0,
  minDurationMin: 60,
  rules: [1, 2, 3, 4, 5, 6, 0].map((weekday) => ({ weekday, startTime: '09:00', endTime: '17:00' })),
  timeOff: [],
  busy: busyAll ? [{ startsAt: '2026-12-20T00:00:00Z', endsAt: '2027-01-10T00:00:00Z' }] : [],
});

function setup(
  rpc: Record<string, unknown>,
  opts: { session?: boolean; web?: Record<string, unknown>; saved?: string[] } = {},
) {
  const calls: Call[] = [];
  const urls: string[] = [];
  const repo = createSupabaseDiscovery({
    call: async <T,>(fn: string, args: Record<string, unknown>, parse: (d: unknown) => CustomerResult<T>) => {
      calls.push({ fn, args });
      return parse(rpc[fn]);
    },
    web: {
      baseUrl: 'https://app.test',
      fetch: async (url) => {
        urls.push(url);
        const key = Object.keys(opts.web ?? {}).find((k) => url.includes(k));
        return { status: key ? 200 : 404, json: async () => (key ? opts.web?.[key] : {}) };
      },
    },
    hasSession: async () => opts.session ?? true,
    mediaUrl: (p) => `https://cdn.test/${p}`,
    getSavedIds: async () => ({ ok: true, value: opts.saved ?? [] }),
    now: () => NOW,
  });
  return { repo, calls, urls };
}

const searchBody = {
  ok: true,
  items: [
    { slug: 'a', displayName: 'A', avatar: { mediaId: MEDIA }, cover: { mediaId: MEDIA }, regions: ['Hà Nội'], categories: ['chan-dung'], categoryNames: ['Chân dung'], minPriceVnd: 900000, verified: true, rating: { count: 5, avg: 4.6 }, nextFreeDate: '2026-12-22' },
    { slug: 'b', displayName: 'B', rating: { count: 1 } },
  ],
  hasMore: true,
  nextCursor: { d: '1', h: 'x', o: 'o', s: '2026-12-21', n: 1, k: 'soonest' },
  rankingVersion: 'a6-v1',
  totalCount: 2,
};

describe('createSupabaseDiscovery › searchPhotographers (K1a)', () => {
  it('calls customer_search_photographers and maps cards; freeDates only where computeSlots finds a slot (BR-02)', async () => {
    const { repo, calls } = setup(
      {
        customer_search_photographers: searchBody,
        customer_get_busy_batch: { ok: true, items: [busyItem('a', false), busyItem('b', true)] },
      },
      { saved: ['a'] },
    );
    const r = await repo.searchPhotographers({ regionId: 1, categoryIds: [2], budgetMax: 2_000_000, withCount: true });
    if (!r.ok) throw new Error(r.error);
    expect(calls[0]).toEqual({
      fn: 'customer_search_photographers',
      args: expect.objectContaining({ p_region_id: 1, p_category_ids: [2], p_budget_max: 2_000_000, p_limit: 12, p_sort: 'soonest', p_with_count: true, p_query: null }),
    });
    expect(calls[1]?.fn).toBe('customer_get_busy_batch');
    expect(calls[1]?.args['p_slugs']).toEqual(['a', 'b']);
    const [a, b] = r.value.items;
    expect(a).toMatchObject({
      avatarUrl: `https://cdn.test/${MEDIA}/w480.webp`,
      coverUrl: `https://cdn.test/${MEDIA}/w480.webp`,
      regions: [{ name: 'Hà Nội' }],
      categories: [{ slug: 'chan-dung', name: 'Chân dung' }],
      rating: { score: 4.6, count: 5 },
      saved: true,
      nextFreeDate: '2026-12-22',
    });
    expect(a?.freeDates.length).toBeGreaterThan(0);
    expect(b?.freeDates).toEqual([]);
    expect(b?.rating).toEqual({ score: null, count: 1 });
    expect(r.value).toMatchObject({ hasMore: true, totalCount: 2, rankingVersion: 'a6-v1' });
    expect(r.value.nextCursor).toMatchObject({ n: 1 });
  });

  it('does not block the list when busy-batch fails', async () => {
    const { repo } = setup({
      customer_search_photographers: searchBody,
      customer_get_busy_batch: { ok: false, error: 'RATE_LIMITED', retryAfterSec: 60 },
    });
    const r = await repo.searchPhotographers({ query: 'Lan' });
    if (!r.ok) throw new Error(r.error);
    expect(r.value.items.every((i) => i.freeDates.length === 0)).toBe(true);
  });

  it('rejects bad input before any call', async () => {
    const { repo, calls } = setup({});
    expect(await repo.searchPhotographers({})).toMatchObject({ ok: false, error: 'VALIDATION' });
    expect(await repo.searchPhotographers({ query: 'a' })).toMatchObject({ ok: false, error: 'VALIDATION' });
    expect(await repo.searchPhotographers({ regionId: 1, budgetMin: 5, budgetMax: 1 })).toMatchObject({ ok: false, error: 'VALIDATION' });
    expect(calls).toHaveLength(0);
  });

  it('maps server errors and malformed bodies', async () => {
    const limited = setup({ customer_search_photographers: { ok: false, error: 'RATE_LIMITED', retryAfterSec: 30 } });
    expect(await limited.repo.searchPhotographers({ regionId: 1 })).toMatchObject({ ok: false, error: 'RATE_LIMITED', retryAfterSec: 30 });
    const bad = setup({ customer_search_photographers: { ok: true, items: 'x' } });
    expect(await bad.repo.searchPhotographers({ regionId: 1 })).toMatchObject({ ok: false, error: 'NETWORK' });
  });

  it('guest (no session) uses the web route, never customer_* RPC', async () => {
    const { repo, calls, urls } = setup(
      {},
      {
        session: false,
        web: {
          '/api/public/discover/search': { ...searchBody, items: [searchBody.items[0]] },
          '/api/public/discover/busy': { ok: true, items: [busyItem('a', false)] },
        },
      },
    );
    const r = await repo.searchPhotographers({ regionId: 3, categoryIds: [1, 2] });
    if (!r.ok) throw new Error(r.error);
    expect(calls).toHaveLength(0);
    expect(urls[0]).toContain('/api/public/discover/search?');
    expect(urls[0]).toContain('region=3');
    expect(urls[0]).toContain('cat=1&cat=2');
    expect(r.value.items[0]?.saved).toBe(false);
    expect(r.value.items[0]?.freeDates.length).toBeGreaterThan(0);
  });
});

describe('createSupabaseDiscovery › getDiscoverHome (K1)', () => {
  it('takes the weekend group (≤ 8 cards)', async () => {
    const { repo, calls } = setup({
      customer_discover_home: {
        ok: true,
        rankingVersion: 'a6-v1',
        groups: [
          { kind: 'category', slug: 'cuoi', items: [{ slug: 'z', displayName: 'Z' }] },
          { kind: 'weekend', items: Array.from({ length: 10 }, (_, i) => ({ slug: `s${i}`, displayName: `S${i}` })) },
        ],
      },
      customer_get_busy_batch: { ok: true, items: [] },
    });
    const r = await repo.getDiscoverHome(5);
    if (!r.ok) throw new Error(r.error);
    expect(calls[0]).toEqual({ fn: 'customer_discover_home', args: { p_region_id: 5 } });
    expect(r.value.freeThisWeekend).toHaveLength(8);
  });
  it('no weekend group → empty', async () => {
    const { repo } = setup({ customer_discover_home: { ok: true, rankingVersion: 'v', groups: [] } });
    expect(await repo.getDiscoverHome(null)).toEqual({ ok: true, value: { freeThisWeekend: [] } });
  });
});

describe('createSupabaseDiscovery › deletion + export (K10)', () => {
  const preview = { ok: true, upcoming: { awaitingDeposit: 1, pendingConfirmation: 0, confirmed: 2 }, reviewCount: 3, savedCount: 4, blockedByActiveBookings: true, isOwner: true };
  it('maps the deletion preview without the ok flag', async () => {
    const { repo } = setup({ customer_get_deletion_preview: preview });
    expect(await repo.getDeletionPreview()).toEqual({
      ok: true,
      value: { upcoming: preview.upcoming, reviewCount: 3, savedCount: 4, blockedByActiveBookings: true, isOwner: true },
    });
  });
  it('request deletion passes p_keep_reviews and surfaces REAUTH_REQUIRED / ACTIVE_BOOKINGS', async () => {
    const ok = setup({ customer_request_account_deletion: { ok: true } });
    expect(await ok.repo.requestAccountDeletion(false)).toEqual({ ok: true, value: undefined });
    expect(ok.calls[0]).toEqual({ fn: 'customer_request_account_deletion', args: { p_keep_reviews: false } });
    const re = setup({ customer_request_account_deletion: { ok: false, error: 'REAUTH_REQUIRED' } });
    expect(await re.repo.requestAccountDeletion(true)).toMatchObject({ ok: false, error: 'REAUTH_REQUIRED' });
    const ac = setup({ customer_request_account_deletion: { ok: false, error: 'ACTIVE_BOOKINGS' } });
    expect(await ac.repo.requestAccountDeletion(true)).toMatchObject({ ok: false, error: 'ACTIVE_BOOKINGS' });
  });
  it('export returns data + truncated; RATE_LIMITED keeps retryAfterSec', async () => {
    const data = { ok: true, exportedAt: '2026-12-21T00:00:00Z', truncated: false, data: { profile: { displayName: 'Lan', termsVersion: 'v1', acceptedTermsAt: '2026-12-01T00:00:00Z', createdAt: '2026-12-01T00:00:00Z', notifyShootReminders: true, notifyReviewPrompts: true }, bookings: [], reviews: [], saved: [] } };
    const { repo } = setup({ customer_export_my_data: data });
    const r = await repo.exportMyData();
    expect(r).toMatchObject({ ok: true, value: { exportedAt: data.exportedAt, truncated: false } });
    const lim = setup({ customer_export_my_data: { ok: false, error: 'RATE_LIMITED', retryAfterSec: 3600 } });
    expect(await lim.repo.exportMyData()).toMatchObject({ ok: false, error: 'RATE_LIMITED', retryAfterSec: 3600 });
  });
  it('getCatalog goi /api/public/catalog (ca khi da dang nhap) va map photoUrl null', async () => {
    const { repo, urls, calls } = setup(
      {},
      { session: true, web: { '/api/public/catalog': { regions: [{ id: 1, slug: 'ha-noi', name: 'Hà Nội' }], categories: [{ id: 2, slug: 'cap-doi', name: 'Cặp đôi', iconKey: null }], styles: [{ id: 3, slug: 'phim', name: 'Phim' }] } } },
    );
    const r = await repo.getCatalog();
    expect(r).toEqual({ ok: true, value: { regions: [{ id: 1, name: 'Hà Nội' }], categories: [{ id: 2, slug: 'cap-doi', name: 'Cặp đôi', photoUrl: null }], styles: [{ id: 3, slug: 'phim', name: 'Phim' }] } });
    expect(urls).toEqual(['https://app.test/api/public/catalog']);
    expect(calls).toHaveLength(0);
    expect(await setup({}).repo.getCatalog()).toMatchObject({ ok: false, error: 'NETWORK' });
    expect(await setup({}, { web: { '/api/public/catalog': { regions: 'x' } } }).repo.getCatalog()).toMatchObject({ ok: false, error: 'NETWORK' });
  });
  const mediaWeb = {
    '/media': { items: [{ id: MEDIA, url: 'https://cdn.test/a/w1080.webp', thumbUrl: 'https://cdn.test/a/w480.webp', categoryId: 2, width: 1000, height: 1500 }], nextCursor: 24 },
    '/api/public/profile/nguyen-an': { kind: 'profile', profile: { categories: [{ id: 2, name: 'Cặp đôi' }, { id: 1, name: 'Chân dung' }] } },
  };
  it('getMedia map cursor/category, categories lay tu ho so va nho theo slug', async () => {
    const { repo, urls } = setup({}, { web: mediaWeb });
    const r = await repo.getMedia({ slug: 'nguyen-an', categoryId: 2, cursor: '24' });
    expect(r).toEqual({
      ok: true,
      value: {
        items: [{ id: MEDIA, url: 'https://cdn.test/a/w1080.webp', thumbUrl: 'https://cdn.test/a/w480.webp', categoryId: 2, width: 1000, height: 1500 }],
        nextCursor: '24',
        categories: [{ id: 2, name: 'Cặp đôi' }, { id: 1, name: 'Chân dung' }],
      },
    });
    expect(urls[0]).toBe('https://app.test/api/public/profile/nguyen-an/media?cursor=24&category=2');
    await repo.getMedia({ slug: 'nguyen-an' });
    expect(urls.filter((u) => u.endsWith('/profile/nguyen-an'))).toHaveLength(1);
  });
  it('getMedia: trang cuoi, slug/tham so sai, 404 va loi ho so khong chan anh', async () => {
    const last = setup({}, { web: { '/media': { items: [], nextCursor: null } } });
    expect(await last.repo.getMedia({ slug: 'nguyen-an' })).toEqual({ ok: true, value: { items: [], nextCursor: null, categories: [] } });
    const { repo, urls } = setup({}, { web: mediaWeb });
    expect(await repo.getMedia({ slug: 'Bad Slug' })).toMatchObject({ ok: false, error: 'NOT_FOUND' });
    expect(await repo.getMedia({ slug: 'nguyen-an', cursor: 'abc' })).toMatchObject({ ok: false, error: 'VALIDATION' });
    expect(await repo.getMedia({ slug: 'nguyen-an', limit: 25 })).toMatchObject({ ok: false, error: 'VALIDATION' });
    expect(urls).toHaveLength(0);
    expect(await setup({}).repo.getMedia({ slug: 'nguyen-an' })).toMatchObject({ ok: false });
  });
});
