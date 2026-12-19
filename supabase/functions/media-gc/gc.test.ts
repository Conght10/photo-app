import { describe, expect, it } from 'vitest';
import { runMediaGc } from './gc.ts';

type Item = { name: string; id: string | null };

function harness(list: unknown, tree: Record<string, Item[]>, ver: { id: string; prefix: string }[] = []) {
  const deleted: string[] = [];
  let completed: unknown = null;
  let verDone: unknown = null;
  const buckets: string[] = [];
  const fake = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    const body = init?.body ? JSON.parse(String(init.body)) : null;
    if (url.endsWith('/rpc/system_list_media_gc')) return Response.json(list);
    if (url.endsWith('/rpc/system_complete_media_gc')) {
      completed = body.p_done;
      return Response.json({});
    }
    if (url.endsWith('/rpc/system_purge_verification_files')) {
      if (body.p_done) {
        verDone = body.p_done;
        return Response.json({});
      }
      return Response.json({ expired: 0, folders: ver });
    }
    if (url.includes('/object/list/')) {
      buckets.push(url.split('/object/list/')[1]);
      const dir = (body.prefix as string) ?? '';
      const items = (tree[dir] ?? []).filter((it) => !deleted.includes(`${dir}/${it.name}`));
      return Response.json(items);
    }
    if (init?.method === 'DELETE') {
      if ((body.prefixes as string[]).some((p) => p.includes('FAIL'))) return new Response(null, { status: 500 });
      deleted.push(...(body.prefixes as string[]));
      return Response.json([]);
    }
    return new Response(null, { status: 400 });
  }) as typeof fetch;
  return { deps: { fetch: fake, supabaseUrl: 'http://db', serviceKey: 'svc' }, deleted, done: () => completed, verDone: () => verDone, buckets };
}

describe('runMediaGc (docs/28 §3.7)', () => {
  it('xoá bản gốc còn sót, thư mục derived (đệ quy) và tệp bằng chứng; báo lại các mục thành công', async () => {
    const h = harness(
      {
        originals: [{ id: 'm1', path: 'o/m1/original.jpg' }, { id: 'm2', path: 'o/FAIL/original.jpg' }],
        folders: [{ id: 'm3', prefix: 'o/m3/derived/' }, { id: 'm4', prefix: 'o/m4/' }],
        evidence: [{ id: 7, path: 'o/m5/evidence.png' }],
      },
      {
        'o/m3/derived': [{ name: 'w480.webp', id: 'a' }, { name: 'w1080.webp', id: 'b' }],
        'o/m4': [{ name: 'derived', id: null }, { name: 'original.jpg', id: 'c' }],
        'o/m4/derived': [{ name: 'w480.webp', id: 'd' }],
      },
    );
    const r = await runMediaGc(h.deps);
    expect(r).toEqual({ originals: 1, folders: 2, evidence: 1, verifications: 0 });
    expect(h.deleted).toEqual(
      expect.arrayContaining(['o/m1/original.jpg', 'o/m3/derived/w480.webp', 'o/m3/derived/w1080.webp', 'o/m4/derived/w480.webp', 'o/m4/original.jpg', 'o/m5/evidence.png']),
    );
    expect(h.done()).toEqual({ originals: ['m1'], folders: ['m3', 'm4'], evidence: [7] });
  });
  it('không có gì để dọn → vẫn báo lại danh sách rỗng', async () => {
    const h = harness({ originals: [], folders: [], evidence: [] }, {});
    expect(await runMediaGc(h.deps)).toEqual({ originals: 0, folders: 0, evidence: 0, verifications: 0 });
    expect(h.done()).toEqual({ originals: [], folders: [], evidence: [] });
  });
  it('xoá thư mục hồ sơ xác minh ở bucket verification-private và chỉ báo lại thư mục xoá được', async () => {
    const h = harness(
      { originals: [], folders: [], evidence: [] },
      { 'u1/v1': [{ name: 'front.jpg', id: 'a' }, { name: 'selfie.jpg', id: 'b' }], 'u2/FAIL': [{ name: 'front.jpg', id: 'c' }] },
      [{ id: 'v1', prefix: 'u1/v1/' }, { id: 'v2', prefix: 'u2/FAIL/' }],
    );
    const r = await runMediaGc(h.deps);
    expect(r.verifications).toBe(1);
    expect(h.deleted).toEqual(['u1/v1/front.jpg', 'u1/v1/selfie.jpg']);
    expect(h.verDone()).toEqual(['v1']);
    expect(new Set(h.buckets)).toEqual(new Set(['verification-private']));
  });
});
