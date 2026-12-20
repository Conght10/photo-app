import { describe, expect, it, vi } from 'vitest';
import { busyBatch, discoverHome, discoveryEnabled, parseSearchParams, searchPhotographers } from './discover-service';
import type { Rpc } from './postgrest';
import type { PublicDeps } from './public-service';

function deps(handler: (fn: string, args: Record<string, unknown>) => unknown) {
  const rpc = vi.fn<Rpc>(async (fn, args) => handler(fn, args));
  const d: PublicDeps = {
    rpc,
    storagePublicUrl: 'https://example.supabase.co/storage/v1/object/public',
    verifyCaptcha: vi.fn(async () => true),
    limit: vi.fn(async () => true),
    now: () => new Date('2026-12-20T00:00:00Z'),
  };
  return { d, rpc };
}
const card = { slug: 'nguyen-an', displayName: 'An' };

describe('discover service (docs/28 §4.2)', () => {
  it('flag chỉ bật khi PUBLIC_DISCOVERY_ENABLED = true', () => {
    expect(discoveryEnabled({})).toBe(false);
    expect(discoveryEnabled({ PUBLIC_DISCOVERY_ENABLED: 'false' })).toBe(false);
    expect(discoveryEnabled({ PUBLIC_DISCOVERY_ENABLED: 'True' })).toBe(true);
  });

  it('map query → tham số RPC, mặc định limit 12 + soonest', async () => {
    const { d, rpc } = deps(() => ({ ok: true, items: [card], hasMore: false, rankingVersion: 'a6-v1' }));
    const r = await searchPhotographers(d, new URLSearchParams('region=1&cat=1,2&min=100000&max=500000&count=1'));
    expect(r.ok && r.data.items).toHaveLength(1);
    expect(rpc).toHaveBeenCalledWith('public_search_photographers', {
      p_query: null, p_region_id: 1, p_category_ids: [1, 2], p_date: null, p_budget_min: 100000, p_budget_max: 500000,
      p_cursor: null, p_limit: 12, p_sort: 'soonest', p_with_count: true,
    });
  });

  it('thiếu cả q và region, limit > 20, sort lạ, cursor hỏng → VALIDATION không gọi RPC', async () => {
    const { d, rpc } = deps(() => ({}));
    for (const qs of ['', 'q=a', 'region=1&limit=21', 'region=1&sort=rating', 'region=1&cursor=%7Bbad', 'region=1&min=9&max=1', 'region=1&cat=1,2,3,4,5']) {
      expect(await searchPhotographers(d, new URLSearchParams(qs))).toEqual({ ok: false, code: 'VALIDATION' });
    }
    expect(rpc).not.toHaveBeenCalled();
  });

  it('cursor JSON hợp lệ được chuyển nguyên; lỗi RPC được giữ mã', async () => {
    const cursor = { d: '2026-12-21', h: 'ab', o: '00000000-0000-0000-0000-000000000001', s: '2026-12-20', n: 1, k: 'soonest' };
    const { d, rpc } = deps(() => ({ ok: false, error: 'VALIDATION' }));
    const r = await searchPhotographers(d, new URLSearchParams({ region: '1', cursor: JSON.stringify(cursor) }));
    expect(r).toEqual({ ok: false, code: 'VALIDATION' });
    expect(rpc.mock.calls[0]?.[1]).toMatchObject({ p_cursor: cursor });
  });

  it('parseSearchParams bỏ tham số rỗng', () => {
    expect(parseSearchParams(new URLSearchParams('q=&region=2&cat='))).toEqual({ region: '2' });
  });

  it('home và busy: validate rồi gọi RPC', async () => {
    const h = deps(() => ({ ok: true, groups: [{ kind: 'weekend', items: [card] }], rankingVersion: 'a6-v1' }));
    const home = await discoverHome(h.d, new URLSearchParams('region=1'));
    expect(home.ok && home.data.groups[0]?.kind).toBe('weekend');
    expect(h.rpc).toHaveBeenCalledWith('public_discover_home', { p_region_id: 1 });
    expect(await discoverHome(h.d, new URLSearchParams('region=abc'))).toEqual({ ok: false, code: 'VALIDATION' });

    const b = deps(() => ({
      ok: true,
      items: [{ slug: 'nguyen-an', timeZone: 'Asia/Ho_Chi_Minh', bufferMin: 15, minNoticeHours: 24, minDurationMin: 60, rules: [], timeOff: [], busy: [] }],
    }));
    const ok = await busyBatch(b.d, new URLSearchParams('slugs=nguyen-an&from=2026-12-21T00:00:00Z&to=2026-12-25T00:00:00Z'));
    expect(ok.ok && ok.data.items[0]?.minDurationMin).toBe(60);
    expect(await busyBatch(b.d, new URLSearchParams('slugs=&from=2026-12-21T00:00:00Z&to=2026-12-25T00:00:00Z'))).toEqual({ ok: false, code: 'VALIDATION' });
    expect(await busyBatch(b.d, new URLSearchParams('slugs=Bad_Slug&from=2026-12-21T00:00:00Z&to=2026-12-25T00:00:00Z'))).toEqual({ ok: false, code: 'VALIDATION' });
  });
});
