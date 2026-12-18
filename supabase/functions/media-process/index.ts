// Edge Function `media-process` (docs/28 §3.3): gọi bởi trigger finalize + pg_cron mỗi phút qua pg_net (như `notify`).
// Xác thực bằng khoá riêng `x-media-secret` (không phải JWT người dùng) — verify_jwt = false trong config.toml.
// Codec wasm (@jsquash/*, docs/17 §media) chỉ nạp ở đây; phần còn lại trong process.ts chạy được ở Node/vitest.
import { decode as decodeJpeg } from 'npm:@jsquash/jpeg@1.6.0';
import { decode as decodePng } from 'npm:@jsquash/png@3.1.1';
import { decode as decodeWebp, encode as encodeWebp } from 'npm:@jsquash/webp@1.5.0';
import { runMediaProcess, type Codec } from './process.ts';

const env = (name: string): string => Deno.env.get(name) ?? '';

function safeEqual(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

const toBuffer = (b: Uint8Array): ArrayBuffer => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;

const codec: Codec = {
  async decode(bytes, format) {
    const img = format === 'jpeg' ? await decodeJpeg(toBuffer(bytes)) : format === 'png' ? await decodePng(toBuffer(bytes)) : await decodeWebp(toBuffer(bytes));
    return { data: img.data, width: img.width, height: img.height };
  },
  async encodeWebp(img, quality) {
    // ImageData giả lập (Edge Runtime không có ImageData toàn cục ở mọi phiên bản).
    const out = await encodeWebp({ data: new Uint8ClampedArray(img.data), width: img.width, height: img.height } as ImageData, { quality });
    return new Uint8Array(out);
  },
};

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', toBuffer(bytes)));
  return Array.from(d, (b) => b.toString(16).padStart(2, '0')).join('');
}

Deno.serve(async (req) => {
  const secret = env('MEDIA_SECRET');
  if (req.method !== 'POST') return new Response(null, { status: 405 });
  if (secret.length < 32 || !safeEqual(req.headers.get('x-media-secret') ?? '', secret)) {
    return new Response(null, { status: 401 });
  }
  try {
    const result = await runMediaProcess({
      fetch,
      supabaseUrl: env('SUPABASE_URL'),
      serviceKey: env('SUPABASE_SERVICE_ROLE_KEY'),
      codec,
      sha256Hex,
    });
    console.log(JSON.stringify({ fn: 'media-process', ...result })); // chỉ số lượng
    return Response.json(result);
  } catch (e) {
    console.error(JSON.stringify({ fn: 'media-process', error: e instanceof Error ? e.message : 'UNKNOWN' }));
    return new Response(null, { status: 500 });
  }
});
