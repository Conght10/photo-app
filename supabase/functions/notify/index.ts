// Edge Function `notify` (docs/04 §5): gọi bởi trigger outbox + pg_cron qua pg_net.
// Xác thực bằng khoá riêng `x-notify-secret` (không phải JWT người dùng) — verify_jwt = false trong config.toml.
import { dispatch } from './dispatch.ts';

const env = (name: string): string => Deno.env.get(name) ?? '';

/** So sánh hằng thời gian để không lộ khoá qua thời gian phản hồi. */
function safeEqual(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

Deno.serve(async (req) => {
  const secret = env('NOTIFY_SECRET');
  if (req.method !== 'POST') return new Response(null, { status: 405 });
  if (secret.length < 32 || !safeEqual(req.headers.get('x-notify-secret') ?? '', secret)) {
    return new Response(null, { status: 401 });
  }
  try {
    const result = await dispatch({
      fetch,
      supabaseUrl: env('SUPABASE_URL'),
      serviceKey: env('SUPABASE_SERVICE_ROLE_KEY'),
      expoUrl: env('EXPO_PUSH_URL') || 'https://exp.host/--/api/v2/push/send',
      expoAccessToken: env('EXPO_ACCESS_TOKEN'),
    });
    // Chỉ ghi số lượng — không token, không nội dung.
    console.log(JSON.stringify({ fn: 'notify', processed: result.processed }));
    return Response.json(result);
  } catch (e) {
    console.error(
      JSON.stringify({ fn: 'notify', error: e instanceof Error ? e.message : 'UNKNOWN' }),
    );
    return new Response(null, { status: 500 });
  }
});
