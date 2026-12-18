import { describe, expect, it } from 'vitest';
import { runMediaGc } from './gc.ts';

type Item = { name: string; id: string | null };

function harness(list: unknown, tree: Record<string, Item[]>) {
  const deleted: string[] = [];
  let completed: unknown = null;
  const fake = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    const body = init?.body ? JSON.parse(String(init.body)) : null;
    if (url.endsWith('/rpc/system_list_media_gc')) return Response.json(list);
    if (url.endsWith('/rpc/system_complete_media_gc')) {
      completed = body.p_done;
      return Response.json({});
    }
    if (url.includes('/object/list/')) {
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
  return { deps: { fetch: fake, supabaseUrl: 'http://db', serviceKey: 'svc' }, deleted, done: () => completed };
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
    expect(r).toEqual({ originals: 1, folders: 2, evidence: 1 });
    expect(h.deleted).toEqual(
      expect.arrayContaining(['o/m1/original.jpg', 'o/m3/derived/w480.webp', 'o/m3/derived/w1080.webp', 'o/m4/derived/w480.webp', 'o/m4/original.jpg', 'o/m5/evidence.png']),
    );
    expect(h.done()).toEqual({ originals: ['m1'], folders: ['m3', 'm4'], evidence: [7] });
  });
  it('không có gì để dọn → vẫn báo lại danh sách rỗng', async () => {
    const h = harness({ originals: [], folders: [], evidence: [] }, {});
    expect(await runMediaGc(h.deps)).toEqual({ originals: 0, folders: 0, evidence: 0 });
    expect(h.done()).toEqual({ originals: [], folders: [], evidence: [] });
  });
});
