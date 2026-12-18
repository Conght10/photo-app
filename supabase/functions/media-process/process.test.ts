import { describe, expect, it } from 'vitest';
import { processJob, runMediaProcess, type ClaimedJob, type Codec, type ProcessDeps } from './process.ts';
import { webpMetadataChunks, type Rgba } from '../../../packages/shared/src/index.ts';

const OWNER = '00000000-0000-4000-8000-000000000001';
const MEDIA = '6f1c2d3e-4b5a-4c7d-8e9f-0a1b2c3d4e5f';
const ORIGINAL = `${OWNER}/${MEDIA}/original.jpg`;

const ascii = (s: string): number[] => [...s].map((c) => c.charCodeAt(0));
const be16 = (n: number): number[] => [(n >>> 8) & 255, n & 255];
const le32 = (n: number): number[] => [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255];

/** JPEG tối thiểu: APP1 EXIF (orientation) + SOF0 (kích thước khai trong header). */
function jpeg(width: number, height: number, orientation: number, extra: number[] = []): Uint8Array {
  const tiff = [0x49, 0x49, 42, 0, 8, 0, 0, 0, 1, 0, 0x12, 0x01, 3, 0, 1, 0, 0, 0, orientation, 0, 0, 0, 0, 0, 0, 0];
  const app1 = [...ascii('Exif'), 0, 0, ...tiff];
  const sof = [0xff, 0xc0, ...be16(17), 8, ...be16(height), ...be16(width), 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1];
  return Uint8Array.from([0xff, 0xd8, 0xff, 0xe1, ...be16(app1.length + 2), ...app1, ...sof, 0xff, 0xda, 0, 2, 0xff, 0xd9, ...extra]);
}
function riff(chunks: [string, number[]][]): Uint8Array {
  const body = chunks.flatMap(([t, d]) => [...ascii(t), ...le32(d.length), ...d, ...(d.length & 1 ? [0] : [])]);
  return Uint8Array.from([...ascii('RIFF'), ...le32(body.length + 4), ...ascii('WEBP'), ...body]);
}

const hex = async (b: Uint8Array): Promise<string> =>
  Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', b)), (x) => x.toString(16).padStart(2, '0')).join('');

/** Ảnh giả: cấp độ xám dựng từ kích thước để dHash/blurhash chạy thật. */
const fakeImage = (w: number, h: number): Rgba => ({
  width: w,
  height: h,
  data: Uint8ClampedArray.from({ length: w * h * 4 }, (_, i) => (i % 4 === 3 ? 255 : (Math.floor(i / 4) % w) % 256)),
});

type Encoded = { width: number; height: number; quality: number };
function makeCodec(opts: { decoded?: Rgba; leak?: boolean; bigAbove?: number; failDecode?: boolean } = {}): Codec & { encoded: Encoded[]; decodeCalls: number } {
  const encoded: Encoded[] = [];
  const c = {
    encoded,
    decodeCalls: 0,
    async decode() {
      c.decodeCalls++;
      if (opts.failDecode) throw new Error('boom');
      return opts.decoded ?? fakeImage(1500, 1000);
    },
    async encodeWebp(img: Rgba, quality: number) {
      encoded.push({ width: img.width, height: img.height, quality });
      const payload = new Array(opts.bigAbove !== undefined && quality > opts.bigAbove ? 3 * 1024 * 1024 : 16).fill(1);
      return riff([...(opts.leak ? ([['EXIF', [1, 2, 3, 4]]] as [string, number[]][]) : []), ['VP8 ', payload]]);
    },
  };
  return c;
}

function harness(original: Uint8Array | null, codec: Codec, opts: { uploadFails?: boolean } = {}) {
  const puts: string[] = [];
  const deleted: string[] = [];
  const rpcCalls: { fn: string; args: unknown }[] = [];
  let claims = 0;
  const jobsToClaim: ClaimedJob[][] = [];
  const fake = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    if (url.includes('/rest/v1/rpc/')) {
      const fn = url.split('/rpc/')[1] as string;
      const args = JSON.parse(String(init?.body));
      rpcCalls.push({ fn, args });
      if (fn === 'system_claim_media_jobs') return Response.json(jobsToClaim[claims++] ?? []);
      return Response.json(1);
    }
    if (method === 'GET') return original ? new Response(original) : new Response(null, { status: 404 });
    if (method === 'POST') {
      if (opts.uploadFails) return new Response(null, { status: 500 });
      puts.push(decodeURIComponent(url.split('/portfolio-incoming/')[1] as string));
      return new Response('{}');
    }
    if (method === 'DELETE') {
      deleted.push(...(JSON.parse(String(init?.body)).prefixes as string[]));
      return new Response('[]');
    }
    return new Response(null, { status: 400 });
  }) as typeof fetch;
  const deps: ProcessDeps = { fetch: fake, supabaseUrl: 'http://db', serviceKey: 'svc', codec, sha256Hex: hex };
  return { deps, puts, deleted, rpcCalls, jobsToClaim };
}

async function job(bytes: Uint8Array, over: Partial<ClaimedJob> = {}): Promise<ClaimedJob> {
  return { id: MEDIA, ownerId: OWNER, kind: 'sample', mime: 'image/jpeg', bytes: bytes.length, sha256: await hex(bytes), originalPath: ORIGINAL, attempts: 1, ...over };
}

describe('processJob — đường thành công (BR-58)', () => {
  it('áp hướng EXIF, tạo 3 cỡ WebP từ pixel, ghi derived, xoá bản gốc, trả hash/blurhash', async () => {
    const original = jpeg(1500, 1000, 6); // xoay 90° → 1000×1500
    const codec = makeCodec();
    const h = harness(original, codec);
    const r = await processJob(await job(original), h.deps);
    expect(r).toMatchObject({ ok: true, width: 1000, height: 1500, originalDeleted: true });
    if (!r.ok) throw new Error('unreachable');
    expect(r.phash).toMatch(/^-?[0-9]{1,19}$/);
    expect(r.blurhash).toHaveLength(28);
    expect(codec.encoded.map((e) => [e.width, e.height])).toEqual([[480, 720], [1000, 1500], [1000, 1500]]);
    expect(h.puts).toEqual([480, 1080, 1920].map((w) => `${OWNER}/${MEDIA}/derived/w${w}.webp`));
    expect(h.deleted).toEqual([ORIGINAL]);
  });
  it('hướng 1 giữ nguyên kích thước', async () => {
    const original = jpeg(1500, 1000, 1);
    const r = await processJob(await job(original), harness(original, makeCodec()).deps);
    expect(r).toMatchObject({ ok: true, width: 1500, height: 1000 });
  });
  it('ảnh quá nặng sau mã hoá → giảm chất lượng cho tới khi ≤ 2 MiB', async () => {
    const original = jpeg(1500, 1000, 1);
    const codec = makeCodec({ bigAbove: 60 });
    const r = await processJob(await job(original), harness(original, codec).deps);
    expect(r.ok).toBe(true);
    expect(codec.encoded.slice(0, 2).map((e) => e.quality)).toEqual([80, 60]);
  });
});

describe('processJob — lỗi kỹ thuật (reject_code) và xoá bản gốc', () => {
  it('không phải ảnh → NOT_IMAGE, không giải mã, xoá bản gốc', async () => {
    const html = Uint8Array.from(ascii('<html>hello</html>'));
    const codec = makeCodec();
    const h = harness(html, codec);
    expect(await processJob(await job(html, { mime: 'image/jpeg' }), h.deps)).toMatchObject({ ok: false, error: 'NOT_IMAGE', originalDeleted: true });
    expect(codec.decodeCalls).toBe(0);
    expect(h.deleted).toEqual([ORIGINAL]);
  });
  it('mime khai báo ≠ định dạng thật → NOT_IMAGE', async () => {
    const original = jpeg(1500, 1000, 1);
    const r = await processJob(await job(original, { mime: 'image/png' }), harness(original, makeCodec()).deps);
    expect(r).toMatchObject({ ok: false, error: 'NOT_IMAGE' });
  });
  it('sha256 lệch → HASH_MISMATCH', async () => {
    const original = jpeg(1500, 1000, 1);
    const r = await processJob(await job(original, { sha256: 'f'.repeat(64) }), harness(original, makeCodec()).deps);
    expect(r).toMatchObject({ ok: false, error: 'HASH_MISMATCH' });
  });
  it('> 24 MP đọc từ header → TOO_LARGE trước khi giải mã', async () => {
    const original = jpeg(5600, 4400, 1); // 24,64 MP
    const codec = makeCodec();
    expect(await processJob(await job(original), harness(original, codec).deps)).toMatchObject({ ok: false, error: 'TOO_LARGE' });
    expect(codec.decodeCalls).toBe(0);
  });
  it('tệp > 10 MiB → TOO_LARGE', async () => {
    const original = jpeg(1500, 1000, 1, new Array(10 * 1024 * 1024).fill(0));
    expect(await processJob(await job(original), harness(original, makeCodec()).deps)).toMatchObject({ ok: false, error: 'TOO_LARGE' });
  });
  it('WebP động → ANIMATED', async () => {
    const animated = riff([['VP8X', [0x02, 0, 0, 0, 1, 0, 0, 1, 0, 0]], ['ANIM', [0, 0, 0, 0, 0, 0]]]);
    expect(await processJob(await job(animated, { mime: 'image/webp' }), harness(animated, makeCodec()).deps)).toMatchObject({ ok: false, error: 'ANIMATED' });
  });
  it('cạnh dài sau khi áp hướng < 1.200 (sample) → TOO_SMALL; avatar ≥ 480 thì qua', async () => {
    const original = jpeg(800, 600, 6);
    const small = makeCodec({ decoded: fakeImage(800, 600) });
    expect(await processJob(await job(original), harness(original, small).deps)).toMatchObject({ ok: false, error: 'TOO_SMALL' });
    const avatar = await processJob(await job(original, { kind: 'avatar' }), harness(original, makeCodec({ decoded: fakeImage(800, 600) })).deps);
    expect(avatar).toMatchObject({ ok: true, width: 600, height: 800 });
  });
  it('codec không giải mã được → NOT_IMAGE', async () => {
    const original = jpeg(1500, 1000, 1);
    expect(await processJob(await job(original), harness(original, makeCodec({ failDecode: true })).deps)).toMatchObject({ ok: false, error: 'NOT_IMAGE' });
  });
});

describe('processJob — lỗi tạm thời giữ bản gốc để thử lại', () => {
  it('không tải được bản gốc → PROCESS_FAILED, không xoá', async () => {
    const h = harness(null, makeCodec());
    expect(await processJob({ ...(await job(jpeg(1500, 1000, 1))) }, h.deps)).toMatchObject({ ok: false, error: 'PROCESS_FAILED', originalDeleted: false });
    expect(h.deleted).toEqual([]);
  });
  it('ghi derived lỗi → PROCESS_FAILED, bản gốc còn nguyên', async () => {
    const original = jpeg(1500, 1000, 1);
    const h = harness(original, makeCodec(), { uploadFails: true });
    expect(await processJob(await job(original), h.deps)).toMatchObject({ ok: false, error: 'PROCESS_FAILED', originalDeleted: false });
    expect(h.deleted).toEqual([]);
  });
  it('BR-58: nếu codec để lọt metadata (EXIF) → không ghi, PROCESS_FAILED', async () => {
    const original = jpeg(1500, 1000, 1);
    const h = harness(original, makeCodec({ leak: true }));
    expect(await processJob(await job(original), h.deps)).toMatchObject({ ok: false, error: 'PROCESS_FAILED' });
    expect(h.puts).toEqual([]);
    expect(h.deleted).toEqual([]);
  });
  it('thiếu originalPath/sha256 → PROCESS_FAILED', async () => {
    const original = jpeg(1500, 1000, 1);
    expect(await processJob(await job(original, { originalPath: null }), harness(original, makeCodec()).deps)).toMatchObject({ ok: false, error: 'PROCESS_FAILED' });
  });
});

describe('đầu ra WebP sạch metadata (kiểm với bytes codec giả)', () => {
  it('derived được ghi không có EXIF/XMP/ICCP', async () => {
    const original = jpeg(1500, 1000, 6);
    const uploaded: Uint8Array[] = [];
    const h = harness(original, makeCodec());
    const inner = h.deps.fetch;
    h.deps.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      if ((init?.method ?? 'GET') === 'POST' && String(input).includes('/storage/')) uploaded.push(init?.body as Uint8Array);
      return inner(input, init);
    }) as typeof fetch;
    await processJob(await job(original), h.deps);
    expect(uploaded).toHaveLength(3);
    for (const u of uploaded) expect(webpMetadataChunks(u)).toEqual([]);
  });
});

describe('runMediaProcess', () => {
  it('claim → xử lý → complete theo lô; lặp tới khi hết việc', async () => {
    const original = jpeg(1500, 1000, 1);
    const good = await job(original);
    const bad = await job(original, { id: '11111111-1111-4111-8111-111111111111', sha256: 'e'.repeat(64) });
    const h = harness(original, makeCodec());
    h.jobsToClaim.push([good, bad]);
    const r = await runMediaProcess(h.deps);
    expect(r).toEqual({ claimed: 2, ok: 1, failed: 1 });
    const complete = h.rpcCalls.find((c) => c.fn === 'system_complete_media_job');
    const results = (complete?.args as { p_results: { ok: boolean; error?: string }[] }).p_results;
    expect(results.map((x) => x.ok)).toEqual([true, false]);
    expect(results[1]?.error).toBe('HASH_MISMATCH');
    expect(h.rpcCalls.filter((c) => c.fn === 'system_claim_media_jobs')).toHaveLength(2);
  });
  it('không có việc → không gọi complete', async () => {
    const h = harness(null, makeCodec());
    expect(await runMediaProcess(h.deps)).toEqual({ claimed: 0, ok: 0, failed: 0 });
    expect(h.rpcCalls.some((c) => c.fn === 'system_complete_media_job')).toBe(false);
  });
});
