import { createMockCustomerRepository } from './customer-mock';
import { MOCK_SLUG } from './customer-mock-data';
import { MOCK_ERROR_QUERY } from './customer-mock-discovery';
import { supabaseDiscoveryStubs } from './customer-supabase-discovery';

const NOW = new Date('2026-12-19T03:00:00.000Z');

function setup(initialTrust: 'new' | 'trusted' = 'new') {
  const mock = createMockCustomerRepository({ now: () => NOW, initialTrust });
  return { mock, repo: mock.repo };
}

describe('searchPhotographers (public_search_photographers)', () => {
  it('requires a region when there is no query', async () => {
    const { repo } = setup();
    expect(await repo.searchPhotographers({})).toMatchObject({ ok: false, error: 'VALIDATION' });
  });

  it('rejects bad query / categories / budget / date', async () => {
    const { repo } = setup();
    const bad = [
      { query: 'a' },
      { regionId: 1, categoryIds: [1, 2, 3, 4, 5] },
      { regionId: 1, budgetMin: 5, budgetMax: 1 },
      { regionId: 1, date: '2027-06-01' as never },
    ];
    for (const req of bad) {
      expect(await repo.searchPhotographers(req)).toMatchObject({ ok: false, error: 'VALIDATION' });
    }
  });

  it('pages by cursor without repeating items and caps limit at 20', async () => {
    const { repo } = setup();
    const a = await repo.searchPhotographers({ query: 'ha', limit: 99 });
    const all = await repo.searchPhotographers({ regionId: 1, limit: 2 });
    expect(a.ok && a.value.items.length <= 20).toBe(true);
    if (!all.ok) throw new Error('search');
    expect(all.value.items).toHaveLength(2);
    if (all.value.hasMore) {
      const next = await repo.searchPhotographers({
        regionId: 1,
        limit: 2,
        cursor: all.value.nextCursor,
      });
      if (!next.ok) throw new Error('next');
      const ids = new Set(all.value.items.map((i) => i.slug));
      expect(next.value.items.every((i) => !ids.has(i.slug))).toBe(true);
    }
  });

  it('sorts by price and returns totalCount on withCount', async () => {
    const { repo } = setup();
    const r = await repo.searchPhotographers({ regionId: 1, sort: 'price_asc', withCount: true });
    if (!r.ok) throw new Error('search');
    const prices = r.value.items.map((i) => i.minPriceVnd ?? Infinity);
    expect(prices).toEqual([...prices].sort((x, y) => x - y));
    expect(r.value.totalCount).toBeGreaterThan(0);
  });

  it('returns an empty page for the empty region and NETWORK on the error query', async () => {
    const { repo, mock } = setup();
    const empty = await repo.searchPhotographers({ regionId: 4 });
    expect(empty).toMatchObject({ ok: true, value: { items: [], hasMore: false } });
    expect(await repo.searchPhotographers({ query: MOCK_ERROR_QUERY })).toMatchObject({
      ok: false,
      error: 'NETWORK',
    });
    mock.discovery.failNextSearch();
    expect(await repo.searchPhotographers({ regionId: 1 })).toMatchObject({ ok: false });
    expect(await repo.searchPhotographers({ regionId: 1 })).toMatchObject({ ok: true });
  });
});

describe('getMedia (public_get_media)', () => {
  it('paginates ≤ 24 and 404s on unknown slug', async () => {
    const { repo } = setup();
    expect(await repo.getMedia({ slug: 'khong-co' })).toMatchObject({
      ok: false,
      error: 'NOT_FOUND',
    });
    const p = await repo.getMedia({ slug: 'minh-anh', limit: 100 });
    if (!p.ok) throw new Error('media');
    expect(p.value.items.length).toBeLessThanOrEqual(24);
  });
});

describe('deletion & export (K10)', () => {
  it('needs fresh re-auth, then deletes', async () => {
    const { repo, mock } = setup();
    await repo.ensureProfile({ displayName: 'Lan', phone: null, termsVersion: 'terms-2026-12' });
    expect(await repo.getDeletionPreview()).toMatchObject({ ok: true });
    mock.discovery.setReauthed(false);
    expect(await repo.requestAccountDeletion(true)).toMatchObject({
      ok: false,
      error: 'REAUTH_REQUIRED',
    });
    mock.discovery.setReauthed(true);
    expect(await repo.requestAccountDeletion(true)).toMatchObject({ ok: true });
    expect(await repo.getMe()).toMatchObject({ ok: false, error: 'ACCOUNT_REQUIRED' });
  });

  it('rate-limits the export to once per 24h', async () => {
    const { repo, mock } = setup();
    await repo.ensureProfile({ displayName: 'Lan', phone: null, termsVersion: 'terms-2026-12' });
    mock.discovery.setReauthed(true);
    expect(await repo.exportMyData()).toMatchObject({ ok: true });
    expect(await repo.exportMyData()).toMatchObject({ ok: false, error: 'RATE_LIMITED' });
  });
});

describe('BR-80 package needs manual approval', () => {
  it('goes to pending_confirmation with approvalKind package', async () => {
    const { repo } = setup('trusted');
    await repo.ensureProfile({
      displayName: 'Lan',
      phone: '+84912345678',
      termsVersion: 'terms-2026-12',
    });
    const r = await repo.createBooking({
      slug: MOCK_SLUG,
      packageId: 'pk-approval',
      startsAt: '2026-12-21T01:00:00.000Z',
      contact: { name: 'Lan', phone: '+84912345678' },
      location: '',
      note: '',
      privacyVersion: 'privacy-2026-12',
      clientRequestId: 'req-approval',
    });
    expect(r).toMatchObject({ ok: true });
    if (!r.ok) return;
    const d = await repo.getBooking(r.value.bookingId);
    expect(d).toMatchObject({
      ok: true,
      value: { status: 'pending_confirmation', approvalKind: 'package' },
    });
  });
});

describe('supabase stubs', () => {
  it('return NOT_IMPLEMENTED until P6c', async () => {
    expect(await supabaseDiscoveryStubs.getCatalog()).toMatchObject({
      ok: false,
      error: 'NOT_IMPLEMENTED',
    });
    expect(await supabaseDiscoveryStubs.exportMyData()).toMatchObject({
      ok: false,
      error: 'NOT_IMPLEMENTED',
    });
  });
});
