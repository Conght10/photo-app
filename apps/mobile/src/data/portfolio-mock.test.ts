import type { PortfolioItem } from './portfolio-types';
import { createMockPortfolioRepository } from './portfolio-mock';
import { createMockPublicProfileRepository } from './public-profile-mock';

describe('mock portfolio repository mirrors the RPC rules', () => {
  it('cover needs an approved, visible sample (BR-39); pending → NOT_ELIGIBLE', async () => {
    const m = createMockPortfolioRepository();
    expect(await m.repo.setCover('m-2')).toMatchObject({
      ok: false,
      error: 'NOT_ELIGIBLE',
      codes: ['MEDIA_NOT_APPROVED'],
    });
    expect((await m.repo.setCover('m-1')).ok).toBe(true);
    expect(m.snapshot().coverMediaId).toBe('m-1');
  });

  it('deleting the cover clears it and reports COVER_APPROVED', async () => {
    const m = createMockPortfolioRepository();
    await m.repo.setCover('m-1');
    const r = await m.repo.remove('m-1');
    expect(r.ok && r.value.blockedReasons).toEqual(['COVER_APPROVED']);
    expect(m.snapshot().coverMediaId).toBeNull();
  });

  it('appeal: once per photo, only for P0x (BR-59)', async () => {
    const m = createMockPortfolioRepository();
    m.decide('m-2', 'rejected', 'P05');
    expect((await m.repo.appeal('m-2', 'Ảnh của tôi')).ok).toBe(true);
    expect(await m.repo.appeal('m-2', 'Lần hai')).toMatchObject({
      ok: false,
      error: 'ALREADY_EXISTS',
    });
    m.decide('m-1', 'rejected', 'PROCESS_FAILED');
    expect(await m.repo.appeal('m-1', 'x')).toMatchObject({ ok: false, error: 'NOT_FOUND' });
  });

  it('appeal window closes after 14 days (BR-59)', async () => {
    const m = createMockPortfolioRepository();
    m.decide('m-2', 'rejected', 'P05');
    m.replace({
      ...m.snapshot(),
      items: m
        .snapshot()
        .items.map((i) =>
          i.id === 'm-2'
            ? { ...i, reviewedAt: new Date(Date.now() - 15 * 86_400_000).toISOString() }
            : i,
        ),
    });
    expect(await m.repo.appeal('m-2', 'muộn')).toMatchObject({ ok: false, error: 'WINDOW_CLOSED' });
  });

  it('hide only works on approved photos', async () => {
    const m = createMockPortfolioRepository();
    expect((await m.repo.setHidden('m-1', true)).ok).toBe(true);
    expect(await m.repo.setHidden('m-2', true)).toMatchObject({ ok: false, error: 'NOT_FOUND' });
  });

  it('reorder rejects unknown ids', async () => {
    const m = createMockPortfolioRepository();
    expect(await m.repo.reorder(['m-2', 'nope'])).toMatchObject({ ok: false, error: 'VALIDATION' });
    expect((await m.repo.reorder(['m-2', 'm-1'])).ok).toBe(true);
    expect(m.snapshot().items.find((i) => i.id === 'm-2')?.sortOrder).toBe(0);
  });

  it('60 live samples → LIMIT_REACHED/MAX_SAMPLES (BR-36)', async () => {
    const m = createMockPortfolioRepository();
    const items = Array.from({ length: 60 }, (_, i) => ({
      ...(m.snapshot().items.slice(0, 1)[0] as PortfolioItem),
      id: `s${i}`,
      sortOrder: i,
    }));
    m.replace({ ...m.snapshot(), items });
    expect(
      await m.repo.createUpload({
        kind: 'sample',
        categoryId: null,
        mime: 'image/jpeg',
        bytes: 1000,
        width: 2000,
        height: 1500,
        sha256: 'b'.repeat(64),
        hasPeople: false,
        subjectsConsent: false,
      }),
    ).toMatchObject({ ok: false, error: 'LIMIT_REACHED', detail: 'MAX_SAMPLES' });
  });
});

describe('mock public profile repository (BR-40)', () => {
  const save = (over = {}) => ({
    bio: 'Chụp phim',
    tagline: '',
    yearsExperience: null,
    styleSlugs: [],
    categoryIds: null,
    regions: null,
    ...over,
  });

  it('saves and reads back', async () => {
    const m = createMockPublicProfileRepository();
    expect(
      (await m.repo.save(save({ categoryIds: [1, 2], regions: { ids: [1, 2], primaryId: 2 } }))).ok,
    ).toBe(true);
    const p = await m.repo.load();
    expect(p.ok && p.value).toMatchObject({
      bio: 'Chụp phim',
      categoryIds: [1, 2],
      primaryRegionId: 2,
    });
  });

  it('5 categories → LIMIT_REACHED and nothing changes', async () => {
    const m = createMockPublicProfileRepository();
    const r = await m.repo.save(save({ categoryIds: [1, 2, 3, 4, 5] }));
    expect(r).toMatchObject({ ok: false, error: 'LIMIT_REACHED' });
    expect(m.snapshot().bio).toBe('');
  });

  it('style outside the catalog → STYLE_INACTIVE; links in tagline → CONTENT_REJECTED', async () => {
    const m = createMockPublicProfileRepository();
    expect(await m.repo.save(save({ styleSlugs: ['khong-co'] }))).toMatchObject({
      detail: 'STYLE_INACTIVE',
    });
    expect(await m.repo.save(save({ tagline: 'zalo www.x.com' }))).toMatchObject({
      detail: 'CONTENT_REJECTED',
    });
  });
});
