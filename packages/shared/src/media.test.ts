import { describe, expect, it } from 'vitest';
import {
  MEDIA_LIMITS,
  appealMediaSchema,
  canAppealMedia,
  createMediaUploadSchema,
  derivedSize,
  extForMime,
  incomingDerivedPath,
  incomingEvidencePath,
  incomingOriginalPath,
  mediaJobResultSchema,
  pickDerivedWidth,
  publicMediaPath,
  publicMediaUrl,
  reorderMediaSchema,
  setCategoriesSchema,
  setRegionsSchema,
  updatePublicProfileSchema,
  validateUploadMeta,
} from './media';

const OWNER = '00000000-0000-4000-8000-000000000001';
const MEDIA = '6f1c2d3e-4b5a-4c7d-8e9f-0a1b2c3d4e5f';
const SHA = 'a'.repeat(64);
const base = { kind: 'sample', mime: 'image/jpeg', bytes: 500_000, width: 2400, height: 1600, sha256: SHA };

describe('đường dẫn Storage (docs/28 §3.2)', () => {
  it('original khớp owner_create_media_upload', () => {
    expect(incomingOriginalPath(OWNER, MEDIA, 'image/jpeg')).toBe(`${OWNER}/${MEDIA}/original.jpg`);
    expect(incomingOriginalPath(OWNER, MEDIA, 'image/png')).toBe(`${OWNER}/${MEDIA}/original.png`);
    expect(incomingOriginalPath(OWNER, MEDIA, 'image/webp')).toBe(`${OWNER}/${MEDIA}/original.webp`);
  });
  it('derived + evidence trong thư mục của thợ', () => {
    expect(incomingDerivedPath(OWNER, MEDIA, 480)).toBe(`${OWNER}/${MEDIA}/derived/w480.webp`);
    expect(incomingEvidencePath(OWNER, MEDIA, 'image/png')).toBe(`${OWNER}/${MEDIA}/evidence.png`);
  });
  it('bản công khai không chứa owner_id', () => {
    expect(publicMediaPath(MEDIA, 1080)).toBe(`${MEDIA}/w1080.webp`);
    expect(publicMediaPath(MEDIA, 1080)).not.toContain(OWNER);
    expect(publicMediaUrl('https://cdn.example/storage/v1/object/public/', MEDIA, 1920)).toBe(
      `https://cdn.example/storage/v1/object/public/portfolio-public/${MEDIA}/w1920.webp`,
    );
  });
  it('từ chối id/mime không hợp lệ (chống path traversal)', () => {
    expect(() => incomingOriginalPath('../x', MEDIA, 'image/jpeg')).toThrow('INVALID_OWNER_ID');
    expect(() => publicMediaPath('a/b', 480)).toThrow('INVALID_MEDIA_ID');
    expect(() => incomingOriginalPath(OWNER, MEDIA, 'image/gif')).toThrow('INVALID_MIME');
    expect(extForMime('text/html')).toBeNull();
    expect(extForMime('constructor')).toBeNull();
  });
});

describe('cỡ bản thu nhỏ', () => {
  it('giữ tỉ lệ, làm tròn', () => {
    expect(derivedSize(3000, 2000, 1080)).toEqual({ width: 1080, height: 720 });
    expect(derivedSize(2000, 3000, 480)).toEqual({ width: 480, height: 720 });
  });
  it('không phóng to', () => {
    expect(derivedSize(1500, 1000, 1920)).toEqual({ width: 1500, height: 1000 });
  });
  it('chiều cao tối thiểu 1', () => {
    expect(derivedSize(6000, 2, 480).height).toBe(1);
  });
  it('đầu vào sai ném lỗi', () => {
    expect(() => derivedSize(0, 10, 480)).toThrow();
  });
  it('chọn cỡ theo bề rộng hiển thị', () => {
    expect(pickDerivedWidth(300)).toBe(480);
    expect(pickDerivedWidth(481)).toBe(1080);
    expect(pickDerivedWidth(1500)).toBe(1920);
    expect(pickDerivedWidth(4000)).toBe(1920);
  });
});

describe('validateUploadMeta (khớp owner_create_media_upload: P28-23)', () => {
  it('hợp lệ', () => expect(validateUploadMeta(base)).toEqual({ ok: true }));
  it('mime lạ → FILE_TYPE', () =>
    expect(validateUploadMeta({ ...base, mime: 'image/gif' })).toMatchObject({ error: 'VALIDATION', detail: 'FILE_TYPE' }));
  it('> 10 MiB → FILE_TOO_LARGE', () =>
    expect(validateUploadMeta({ ...base, bytes: MEDIA_LIMITS.maxBytes + 1 })).toMatchObject({ detail: 'FILE_TOO_LARGE' }));
  it('đúng 10 MiB vẫn được', () => expect(validateUploadMeta({ ...base, bytes: MEDIA_LIMITS.maxBytes }).ok).toBe(true));
  it('cạnh dài < 1.200 → IMAGE_TOO_SMALL; = 1.200 được', () => {
    expect(validateUploadMeta({ ...base, width: 1199, height: 800 })).toMatchObject({ detail: 'IMAGE_TOO_SMALL' });
    expect(validateUploadMeta({ ...base, width: 1200, height: 800 }).ok).toBe(true);
  });
  it('cạnh dài > 6.000 bị từ chối', () =>
    expect(validateUploadMeta({ ...base, width: 6001, height: 100 })).toMatchObject({ detail: 'FILE_TOO_LARGE' }));
  it('avatar chỉ cần ≥ 480', () => {
    expect(validateUploadMeta({ ...base, kind: 'avatar', width: 480, height: 480 }).ok).toBe(true);
    expect(validateUploadMeta({ ...base, kind: 'avatar', width: 479, height: 300 })).toMatchObject({ detail: 'IMAGE_TOO_SMALL' });
  });
  it('BR-61: có người thiếu cam kết → NOT_ELIGIBLE CONSENT_REQUIRED', () => {
    expect(validateUploadMeta({ ...base, hasPeople: true })).toEqual({ ok: false, error: 'NOT_ELIGIBLE', codes: ['CONSENT_REQUIRED'] });
    expect(validateUploadMeta({ ...base, hasPeople: true, subjectsConsent: true }).ok).toBe(true);
  });
  it('sha256/kind sai → VALIDATION', () => {
    expect(validateUploadMeta({ ...base, sha256: 'zz' })).toMatchObject({ error: 'VALIDATION' });
    expect(validateUploadMeta({ ...base, kind: 'cover' })).toMatchObject({ error: 'VALIDATION' });
  });
});

describe('khiếu nại (BR-59)', () => {
  const now = new Date('2026-12-20T00:00:00Z');
  const rejected = { status: 'rejected', rejectCode: 'P03', reviewedAt: '2026-12-10T00:00:00Z' };
  it('P0x trong 14 ngày, chưa khiếu nại', () => expect(canAppealMedia(rejected, false, now)).toBe(true));
  it('quá 14 ngày', () => expect(canAppealMedia({ ...rejected, reviewedAt: '2026-12-05T00:00:00Z' }, false, now)).toBe(false));
  it('đã khiếu nại', () => expect(canAppealMedia(rejected, true, now)).toBe(false));
  it('lỗi kỹ thuật không khiếu nại được', () => expect(canAppealMedia({ ...rejected, rejectCode: 'ANIMATED' }, false, now)).toBe(false));
  it('không phải rejected', () => expect(canAppealMedia({ ...rejected, status: 'approved' }, false, now)).toBe(false));
});

describe('schema zod cho RPC', () => {
  it('createMediaUpload: mặc định hasPeople=false', () => {
    const r = createMediaUploadSchema.parse({ kind: 'sample', mime: 'image/png', bytes: 10, width: 1200, height: 800, sha256: SHA });
    expect(r.hasPeople).toBe(false);
    expect(r.categoryId).toBeNull();
  });
  it('createMediaUpload: từ chối mime/bytes sai', () => {
    expect(createMediaUploadSchema.safeParse({ ...base, mime: 'image/gif' }).success).toBe(false);
    expect(createMediaUploadSchema.safeParse({ ...base, bytes: MEDIA_LIMITS.maxBytes + 1 }).success).toBe(false);
  });
  it('regions: 1..5, primary ∈ danh sách, không trùng', () => {
    expect(setRegionsSchema.safeParse({ regionIds: [1, 2], primaryId: 2 }).success).toBe(true);
    expect(setRegionsSchema.safeParse({ regionIds: [1, 2], primaryId: 3 }).success).toBe(false);
    expect(setRegionsSchema.safeParse({ regionIds: [1, 1], primaryId: 1 }).success).toBe(false);
    expect(setRegionsSchema.safeParse({ regionIds: [1, 2, 3, 4, 5, 6], primaryId: 1 }).success).toBe(false);
    expect(setRegionsSchema.safeParse({ regionIds: [], primaryId: 1 }).success).toBe(false);
  });
  it('categories: 1..4', () => {
    expect(setCategoriesSchema.safeParse({ categoryIds: [1, 2, 3, 4] }).success).toBe(true);
    expect(setCategoriesSchema.safeParse({ categoryIds: [1, 2, 3, 4, 5] }).success).toBe(false);
  });
  it('hồ sơ công khai: tagline ≤ 80, ≤ 3 phong cách', () => {
    expect(updatePublicProfileSchema.safeParse({ tagline: 'a'.repeat(81), styleSlugs: [], yearsExperience: null }).success).toBe(false);
    expect(updatePublicProfileSchema.safeParse({ tagline: null, styleSlugs: ['a', 'b', 'c', 'd'], yearsExperience: 3 }).success).toBe(false);
    expect(updatePublicProfileSchema.safeParse({ tagline: ' Chụp cưới ', styleSlugs: ['a'], yearsExperience: 61 }).success).toBe(false);
    expect(updatePublicProfileSchema.parse({ tagline: ' Chụp cưới ', styleSlugs: ['a'], yearsExperience: 5 }).tagline).toBe('Chụp cưới');
  });
  it('reorder + appeal', () => {
    expect(reorderMediaSchema.safeParse({ orderedIds: [MEDIA, MEDIA] }).success).toBe(false);
    expect(reorderMediaSchema.safeParse({ orderedIds: [MEDIA] }).success).toBe(true);
    expect(appealMediaSchema.safeParse({ mediaId: MEDIA, body: '' }).success).toBe(false);
    expect(appealMediaSchema.safeParse({ mediaId: MEDIA, body: 'a'.repeat(501) }).success).toBe(false);
  });
  it('kết quả job: ok/lỗi, mã lỗi sạch', () => {
    expect(mediaJobResultSchema.safeParse({ id: MEDIA, ok: true, width: 10, height: 10, phash: '-1', blurhash: 'LEHV6nWB2yk8', originalDeleted: true }).success).toBe(true);
    expect(mediaJobResultSchema.safeParse({ id: MEDIA, ok: false, error: 'ANIMATED' }).success).toBe(true);
    expect(mediaJobResultSchema.safeParse({ id: MEDIA, ok: false, error: 'a b!' }).success).toBe(false);
    expect(mediaJobResultSchema.safeParse({ id: MEDIA, ok: true, width: 10, height: 10, phash: 'abc', blurhash: 'LEHV6nWB2yk8', originalDeleted: true }).success).toBe(false);
  });
});
