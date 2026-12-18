import { createMockPortfolioRepository } from './portfolio-mock';
import { cancelUpload, runUpload, type UploadJob } from './portfolio-upload';
import type { PreparedPhoto } from './portfolio-types';

const photo = (over: Partial<PreparedPhoto> = {}): PreparedPhoto => ({
  uri: 'file:///a.jpg',
  mime: 'image/jpeg',
  width: 2560,
  height: 1707,
  byteLength: 900_000,
  sha256: 'a'.repeat(64),
  data: new ArrayBuffer(8),
  ...over,
});
const job = (over: Partial<UploadJob> = {}, p: Partial<PreparedPhoto> = {}): UploadJob => ({
  photo: photo(p),
  kind: 'sample',
  categoryId: null,
  hasPeople: false,
  subjectsConsent: false,
  ...over,
});

describe('runUpload (UC-T03 bước 2–5)', () => {
  it('create → upload → finalize moves the photo to pending_review (BR-35)', async () => {
    const m = createMockPortfolioRepository();
    const steps: string[] = [];
    const j = job();
    const r = await runUpload(m.repo, j, (s) => steps.push(s));
    expect(r.ok).toBe(true);
    expect(steps).toEqual(['creating', 'uploading', 'finalizing', 'done']);
    const row = m.snapshot().items.find((i) => i.id === j.mediaId);
    expect(row?.status).toBe('pending_review');
  });

  it('calls the repository in the documented order', async () => {
    const m = createMockPortfolioRepository();
    const calls: string[] = [];
    const spy = {
      ...m.repo,
      createUpload: (i: Parameters<typeof m.repo.createUpload>[0]) => (
        calls.push('create'),
        m.repo.createUpload(i)
      ),
      uploadBytes: (...a: Parameters<typeof m.repo.uploadBytes>) => (
        calls.push('bytes'),
        m.repo.uploadBytes(...a)
      ),
      finalizeUpload: (id: string) => (calls.push('finalize'), m.repo.finalizeUpload(id)),
    };
    await runUpload(spy, job());
    expect(calls).toEqual(['create', 'bytes', 'finalize']);
  });

  it('IMAGE_TOO_SMALL is caught on device and nothing is created (BR-35)', async () => {
    const m = createMockPortfolioRepository();
    const before = m.snapshot().items.length;
    const r = await runUpload(m.repo, job({}, { width: 800, height: 500 }));
    expect(r).toMatchObject({ ok: false, error: 'VALIDATION', detail: 'IMAGE_TOO_SMALL' });
    expect(m.snapshot().items).toHaveLength(before);
  });

  it('FILE_TOO_LARGE after resize is caught on device (BR-35)', async () => {
    const m = createMockPortfolioRepository();
    const r = await runUpload(m.repo, job({}, { byteLength: 11 * 1024 * 1024 }));
    expect(r).toMatchObject({ ok: false, error: 'VALIDATION', detail: 'FILE_TOO_LARGE' });
  });

  it('people without consent never reaches the server (BR-61)', async () => {
    const m = createMockPortfolioRepository();
    const r = await runUpload(m.repo, job({ hasPeople: true, subjectsConsent: false }));
    expect(r).toMatchObject({ ok: false, error: 'NOT_ELIGIBLE', codes: ['CONSENT_REQUIRED'] });
  });

  it('server flag off surfaces FORBIDDEN/FEATURE_DISABLED', async () => {
    const m = createMockPortfolioRepository();
    m.setUploadEnabled(false);
    const r = await runUpload(m.repo, job());
    expect(r).toMatchObject({ ok: false, error: 'FORBIDDEN', detail: 'FEATURE_DISABLED' });
  });

  it('same sha256 twice → ALREADY_EXISTS (BR-36)', async () => {
    const m = createMockPortfolioRepository();
    expect((await runUpload(m.repo, job())).ok).toBe(true);
    expect(await runUpload(m.repo, job())).toMatchObject({ ok: false, error: 'ALREADY_EXISTS' });
  });

  it('keeps the job so a network failure resumes without creating a second row', async () => {
    const m = createMockPortfolioRepository();
    let fail = true;
    const flaky = {
      ...m.repo,
      uploadBytes: async (...a: Parameters<typeof m.repo.uploadBytes>) =>
        fail ? ({ ok: false, error: 'NETWORK' } as const) : m.repo.uploadBytes(...a),
    };
    const j = job();
    expect(await runUpload(flaky, j)).toMatchObject({ ok: false, error: 'NETWORK' });
    const firstId = j.mediaId;
    expect(firstId).toBeDefined();
    fail = false;
    const rows = m.snapshot().items.length;
    expect((await runUpload(flaky, j)).ok).toBe(true);
    expect(j.mediaId).toBe(firstId);
    expect(m.snapshot().items).toHaveLength(rows);
  });

  it('cancelUpload removes the half-created row', async () => {
    const m = createMockPortfolioRepository();
    const j = job();
    await runUpload({ ...m.repo, uploadBytes: async () => ({ ok: false, error: 'NETWORK' }) }, j);
    await cancelUpload(m.repo, j);
    expect(m.snapshot().items.find((i) => i.id === j.mediaId)?.status).toBe('removed');
  });

  it('avatar uploads drop the category (docs/28)', async () => {
    const m = createMockPortfolioRepository();
    const j = job({ kind: 'avatar', categoryId: 2 }, { width: 600, height: 600 });
    expect((await runUpload(m.repo, j)).ok).toBe(true);
    expect(m.snapshot().items.find((i) => i.id === j.mediaId)?.categoryId).toBeNull();
  });
});
