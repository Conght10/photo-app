import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PublicDeps } from './public-service';

const MEDIA = '00000000-0000-4000-8000-000000000010';
const item = {
  id: MEDIA,
  width: 1600,
  height: 1000,
  categoryId: 2,
  paths: { w480: `${MEDIA}/w480.webp`, w1080: `${MEDIA}/w1080.webp`, w1920: `${MEDIA}/w1920.webp` },
};
const catalogRpc = {
  ok: true,
  regions: [{ id: 1, slug: 'ha-noi', name: 'Hà Nội' }],
  categories: [{ id: 1, slug: 'chan-dung', name: 'Chân dung', iconKey: 'user' }],
  styles: [{ id: 1, slug: 'phim', name: 'Phim' }],
};

let allowed = true;
const rpc = vi.fn();
const deps: PublicDeps = {
  rpc,
  storagePublicUrl: 'https://x.supabase.co/storage/v1/object/public',
  verifyCaptcha: async () => true,
  limit: vi.fn(async () => allowed),
  now: () => new Date('2026-12-20T00:00:00Z'),
};
vi.mock('./deps', () => ({ publicDeps: () => deps }));

const { GET: catalogGET } = await import('../../app/api/public/catalog/route');
const { GET: mediaGET } = await import('../../app/api/public/profile/[slug]/media/route');

const media = (qs: string, slug = 'nguyen-an', headers: Record<string, string> = {}) =>
  mediaGET(new Request(`http://t/api/public/profile/${slug}/media${qs}`, { headers }), {
    params: Promise.resolve({ slug }),
  });

beforeEach(() => {
  allowed = true;
  rpc.mockReset();
  vi.mocked(deps.limit).mockClear();
});

describe('GET /api/public/catalog', () => {
  it('trả danh mục, cache 1 giờ, không cần cờ discovery', async () => {
    rpc.mockResolvedValue(catalogRpc);
    const res = await catalogGET(new Request('http://t/api/public/catalog'));
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toContain('s-maxage=3600');
    const body = (await res.json()) as typeof catalogRpc;
    expect(body.regions[0]?.name).toBe('Hà Nội');
    expect(body.styles).toHaveLength(1);
  });

  it('có Authorization → no-store; vượt rate limit → 429; RPC trả lạ → 500', async () => {
    rpc.mockResolvedValue(catalogRpc);
    const auth = await catalogGET(new Request('http://t/api/public/catalog', { headers: { authorization: 'Bearer x' } }));
    expect(auth.headers.get('cache-control')).toBe('no-store');
    rpc.mockResolvedValue({ ok: false, error: 'INTERNAL' });
    expect((await catalogGET(new Request('http://t/api/public/catalog'))).status).toBe(500);
    allowed = false;
    const res = await catalogGET(new Request('http://t/api/public/catalog'));
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: { code: 'RATE_LIMITED' } });
  });
});

describe('GET /api/public/profile/:slug/media', () => {
  it('map cursor + category sang RPC, trả url/thumbUrl đã dựng, không lộ gì ngoài paths đã duyệt', async () => {
    rpc.mockResolvedValue({ ok: true, items: [item], nextCursor: 24 });
    const res = await media('?cursor=24&category=2');
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toContain('s-maxage=60');
    expect(rpc).toHaveBeenCalledWith('public_get_media', { p_slug: 'nguyen-an', p_cursor: 24, p_limit: 24, p_category_id: 2 });
    const body = (await res.json()) as { items: { url: string; thumbUrl: string }[]; nextCursor: number | null };
    expect(body.nextCursor).toBe(24);
    expect(body.items[0]?.url).toBe(`https://x.supabase.co/storage/v1/object/public/portfolio-public/${MEDIA}/w1080.webp`);
    expect(body.items[0]?.thumbUrl).toContain('/w480.webp');
  });

  it('trang cuối (thiếu nextCursor) → nextCursor null', async () => {
    rpc.mockResolvedValue({ ok: true, items: [item] });
    const body = (await (await media('')).json()) as { nextCursor: number | null };
    expect(body.nextCursor).toBeNull();
    expect(rpc).toHaveBeenCalledWith('public_get_media', { p_slug: 'nguyen-an', p_cursor: 0, p_limit: 24 });
  });

  it('tham số sai → 400 không gọi RPC', async () => {
    for (const qs of ['?cursor=-1', '?cursor=abc', '?cursor=1.5', '?category=x', '?category=0', '?category=99999999']) {
      const res = await media(qs);
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: { code: 'VALIDATION' } });
    }
    expect((await media('', 'Bad Slug!')).status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('slug không có → 404; vượt rate limit → 429 trước khi gọi RPC; lỗi bất ngờ → 500', async () => {
    rpc.mockResolvedValue({ ok: false, error: 'NOT_FOUND' });
    expect((await media('')).status).toBe(404);
    rpc.mockRejectedValue(new Error('boom'));
    expect((await media('')).status).toBe(500);
    rpc.mockClear();
    allowed = false;
    expect((await media('')).status).toBe(429);
    expect(rpc).not.toHaveBeenCalled();
  });
});
