// Edge Function `media-gc` (docs/28 §3.7): chạy hằng ngày (pg_cron → pg_net), khoá riêng `x-media-secret`, verify_jwt = false.
import { runMediaGc } from './gc.ts';

const env = (name: string): string => Deno.env.get(name) ?? '';

function safeEqual(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

Deno.serve(async (req) => {
  const secret = env('MEDIA_SECRET');
  if (req.method !== 'POST') return new Response(null, { status: 405 });
  if (secret.length < 32 || !safeEqual(req.headers.get('x-media-secret') ?? '', secret)) {
    return new Response(null, { status: 401 });
  }
  try {
    const result = await runMediaGc({ fetch, supabaseUrl: env('SUPABASE_URL'), serviceKey: env('SUPABASE_SERVICE_ROLE_KEY') });
    console.log(JSON.stringify({ fn: 'media-gc', ...result }));
    return Response.json(result);
  } catch (e) {
    console.error(JSON.stringify({ fn: 'media-gc', error: e instanceof Error ? e.message : 'UNKNOWN' }));
    return new Response(null, { status: 500 });
  }
});
