import { describe, expect, it, vi } from 'vitest';
import type { Rpc } from './postgrest';
import { getPublicReviews } from './public-reviews';
import { getProfile, type PublicDeps } from './public-service';

function deps(handler: (fn: string, args: Record<string, unknown>) => unknown) {
  const rpc = vi.fn<Rpc>(async (fn, args) => handler(fn, args));
  const d: PublicDeps = {
    rpc,
    storagePublicUrl: 'https://example.supabase.co/storage/v1/object/public',
    verifyCaptcha: vi.fn(async () => true),
    limit: vi.fn(async () => true),
    now: () => new Date('2026-12-19T00:00:00Z'),
  };
  return { d, rpc };
}

describe('getPublicReviews', () => {
  it('trang đầu: có summary; RPC trả null cho nextCursor khi hết trang vẫn parse được', async () => {
    const { d, rpc } = deps(() => ({
      ok: true,
      items: [{ rating: 5, body: 'Chụp đẹp', authorDisplay: 'Lan P.', shootMonth: '2026-11' }],
      nextCursor: null,
      summary: { count: 1 },
    }));
    const r = await getPublicReviews(d, 'nguyen-an', 0);
    expect(r.ok && r.data.items).toHaveLength(1);
    expect(r.ok && r.data.nextCursor).toBeNull();
    expect(r.ok && r.data.summary?.avg).toBeUndefined();
    expect(rpc).toHaveBeenCalledWith('public_get_reviews', { p_slug: 'nguyen-an', p_cursor: 0, p_limit: 10 });
  });
  it('trang sau: summary null', async () => {
    const { d } = deps(() => ({ ok: true, items: [], nextCursor: null, summary: null }));
    const r = await getPublicReviews(d, 'nguyen-an', 10);
    expect(r.ok && r.data.summary).toBeNull();
  });
  it('NOT_FOUND được giữ; cursor/slug sai → VALIDATION không gọi RPC', async () => {
    const { d, rpc } = deps(() => ({ ok: false, error: 'NOT_FOUND' }));
    expect(await getPublicReviews(d, 'nguyen-an', 0)).toEqual({ ok: false, code: 'NOT_FOUND' });
    expect(await getPublicReviews(d, 'nguyen-an', -1)).toEqual({ ok: false, code: 'VALIDATION' });
    expect(await getPublicReviews(d, 'Bad Slug!', 0)).toEqual({ ok: false, code: 'VALIDATION' });
    expect(rpc).toHaveBeenCalledTimes(1);
  });
});

describe('getProfile rating', () => {
  it('đọc rating additive (count, avg có thể vắng)', async () => {
    const base = { slug: 'nguyen-an', displayName: 'An', bio: null, avatarUrl: null, timezone: 'Asia/Ho_Chi_Minh', cancelPolicy: null, acceptsDeposit: false };
    const { d } = deps(() => ({ ok: true, profile: { ...base, rating: { count: 2 } }, packages: [] }));
    const r = await getProfile(d, 'nguyen-an');
    expect(r.ok && r.data.kind === 'profile' && r.data.profile.rating).toEqual({ count: 2 });
  });
});
