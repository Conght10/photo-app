import type { Json } from '@shotbook/shared';
import type { Db } from '@/lib/supabase';
import { callRpc, parseMediaRpc } from './media-result';
import { createSupabasePortfolioRepository } from './portfolio-repository';

describe('parseMediaRpc maps RPC JSON to errors', () => {
  it('keeps detail and codes', () => {
    expect(parseMediaRpc({ ok: false, error: 'FORBIDDEN', detail: 'FEATURE_DISABLED' })).toEqual({
      ok: false,
      error: 'FORBIDDEN',
      detail: 'FEATURE_DISABLED',
    });
    expect(
      parseMediaRpc({ ok: false, error: 'NOT_ELIGIBLE', codes: ['CONSENT_REQUIRED'] }),
    ).toEqual({
      ok: false,
      error: 'NOT_ELIGIBLE',
      codes: ['CONSENT_REQUIRED'],
    });
  });
  it.each([
    'VALIDATION',
    'LIMIT_REACHED',
    'ALREADY_EXISTS',
    'WINDOW_CLOSED',
    'INVALID_TRANSITION',
    'NOT_FOUND',
  ])('passes %s through', (error) =>
    expect(parseMediaRpc({ ok: false, error })).toMatchObject({ ok: false, error }),
  );
  it('unknown code or garbage is never treated as success', () => {
    expect(parseMediaRpc({ ok: false, error: 'WAT' })).toMatchObject({
      ok: false,
      error: 'VALIDATION',
    });
    expect(parseMediaRpc(null)).toMatchObject({ ok: false });
    expect(parseMediaRpc([] as Json)).toMatchObject({ ok: false });
  });
});

const fakeDb = (rpc: jest.Mock, storage?: unknown) =>
  ({ rpc, ...(storage ? { storage } : {}) }) as unknown as Db;

describe('callRpc / supabase portfolio repository', () => {
  it('transport error → NETWORK', async () => {
    const db = fakeDb(jest.fn().mockResolvedValue({ data: null, error: { message: 'x' } }));
    expect(await callRpc(db, 'owner_delete_media', {})).toEqual({ ok: false, error: 'NETWORK' });
    expect(
      await callRpc(fakeDb(jest.fn().mockRejectedValue(new Error('x'))), 'owner_delete_media', {}),
    ).toEqual({
      ok: false,
      error: 'NETWORK',
    });
  });

  it('createUpload sends the p_* arguments and returns mediaId/path', async () => {
    const rpc = jest
      .fn()
      .mockResolvedValue({
        data: { ok: true, mediaId: 'id1', path: 'o/id1/original.jpg' },
        error: null,
      });
    const repo = createSupabasePortfolioRepository(fakeDb(rpc));
    const r = await repo.createUpload({
      kind: 'sample',
      categoryId: 3,
      mime: 'image/jpeg',
      bytes: 10,
      width: 2000,
      height: 1500,
      sha256: 'c'.repeat(64),
      hasPeople: true,
      subjectsConsent: true,
    });
    expect(r).toEqual({ ok: true, value: { mediaId: 'id1', path: 'o/id1/original.jpg' } });
    expect(rpc).toHaveBeenCalledWith('owner_create_media_upload', {
      p_kind: 'sample',
      p_category_id: 3,
      p_mime: 'image/jpeg',
      p_bytes: 10,
      p_width: 2000,
      p_height: 1500,
      p_sha256: 'c'.repeat(64),
      p_has_people: true,
      p_subjects_consent: true,
    });
  });

  it('createUpload surfaces FEATURE_DISABLED', async () => {
    const rpc = jest
      .fn()
      .mockResolvedValue({
        data: { ok: false, error: 'FORBIDDEN', detail: 'FEATURE_DISABLED' },
        error: null,
      });
    const repo = createSupabasePortfolioRepository(fakeDb(rpc));
    expect(
      await repo.createUpload({
        kind: 'sample',
        categoryId: null,
        mime: 'image/jpeg',
        bytes: 1,
        width: 2000,
        height: 2000,
        sha256: 'd'.repeat(64),
        hasPeople: false,
        subjectsConsent: false,
      }),
    ).toMatchObject({ ok: false, error: 'FORBIDDEN', detail: 'FEATURE_DISABLED' });
  });

  it('uploadBytes puts the file in portfolio-incoming at the given path', async () => {
    const upload = jest.fn().mockResolvedValue({ error: null });
    const from = jest.fn().mockReturnValue({ upload });
    const repo = createSupabasePortfolioRepository(fakeDb(jest.fn(), { from }));
    const data = new ArrayBuffer(4);
    expect((await repo.uploadBytes('o/id/original.jpg', data, 'image/jpeg')).ok).toBe(true);
    expect(from).toHaveBeenCalledWith('portfolio-incoming');
    expect(upload).toHaveBeenCalledWith('o/id/original.jpg', data, { contentType: 'image/jpeg' });
  });

  it('previewUrls: approved → public w480, pending → signed derived w480 of the owner', async () => {
    const createSignedUrls = jest
      .fn()
      .mockResolvedValue({ data: [{ signedUrl: 'https://signed/p' }] });
    const getPublicUrl = jest.fn((p: string) => ({ data: { publicUrl: `https://pub/${p}` } }));
    const from = jest.fn((bucket: string) =>
      bucket === 'portfolio-public' ? { getPublicUrl } : { createSignedUrls },
    );
    const db = {
      storage: { from },
      auth: { getSession: async () => ({ data: { session: { user: { id: 'owner1' } } } }) },
    } as unknown as Db;
    const base = {
      kind: 'sample',
      categoryId: null,
      caption: null,
      altText: null,
      sortOrder: 0,
      rejectCode: null,
      hiddenByOwner: false,
      hiddenByOperator: false,
      hasPeople: false,
      width: 1,
      height: 1,
      reviewedAt: null,
      createdAt: '',
    } as const;
    const urls = await createSupabasePortfolioRepository(db).previewUrls([
      { ...base, id: 'a', status: 'approved' },
      { ...base, id: 'p', status: 'pending_review' },
    ]);
    expect(urls).toEqual({ a: 'https://pub/a/w480.webp', p: 'https://signed/p' });
    expect(createSignedUrls).toHaveBeenCalledWith(['owner1/p/derived/w480.webp'], 3600);
  });
});
