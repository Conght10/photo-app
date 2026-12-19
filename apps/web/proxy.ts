import { NextResponse, type NextRequest } from 'next/server';
import { sentryConnectOrigin } from './src/lib/sentry-options';
import { rawWebPublicEnv, sentryDsn } from './src/lib/web-env';
import { gateRequest, isOpsHost, normalizeOpsHost } from './src/ops/host';
import { refreshOpsSession } from './src/ops/session-refresh';

/**
 * CSP theo từng request với nonce (docs/14-security.md §4.2).
 * Next.js tự gắn nonce cho script của nó khi request có header Content-Security-Policy.
 * Không dùng 'unsafe-inline' cho script ở production.
 */
/** `sentryDsn` rỗng → `connect-src 'self'` như cũ; có DSN → thêm đúng origin ingest của Sentry. */
export function supabaseStorageOrigin(supabaseUrl?: string): string | null {
  if (!supabaseUrl) return null;
  try {
    const url = new URL(supabaseUrl);
    if (url.protocol !== 'https:' && url.hostname !== 'localhost' && url.hostname !== '127.0.0.1')
      return null;
    return url.origin;
  } catch {
    return null;
  }
}

/**
 * `ops` (host vận hành, ADR-024): chặt hơn web khách — không Turnstile, không frame, không Sentry (không gửi dữ liệu ra ngoài từ
 * màn kiểm duyệt); img-src vẫn cho origin Storage để xem ảnh bằng URL ký ngắn hạn.
 */
export function buildCsp(
  nonce: string,
  isDev: boolean,
  sentryDsn?: string,
  supabaseUrl?: string,
  ops = false,
): string {
  const sentryOrigin = ops ? null : sentryConnectOrigin(sentryDsn);
  const storageOrigin = supabaseStorageOrigin(supabaseUrl);
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${ops ? '' : ' https://challenges.cloudflare.com'}${isDev ? " 'unsafe-eval'" : ''}`,
    // style attribute của React cần 'unsafe-inline' cho style (rủi ro thấp hơn nhiều so với script)
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data:${storageOrigin ? ` ${storageOrigin}` : ''}`,
    "font-src 'self'",
    `connect-src 'self'${sentryOrigin ? ` ${sentryOrigin}` : ''}`,
    ops ? "frame-src 'none'" : 'frame-src https://challenges.cloudflare.com',
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
  ].join('; ');
}

function notFoundResponse(ops: boolean): NextResponse {
  const headers: Record<string, string> = {
    'Content-Type': 'text/plain; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  };
  if (ops) headers['X-Robots-Tag'] = 'noindex, nofollow';
  return new NextResponse('Not Found', { status: 404, headers });
}

export async function proxy(request: NextRequest): Promise<NextResponse> {
  const opsHost = normalizeOpsHost(process.env.OPS_HOST);
  const host = request.headers.get('host');
  const decision = gateRequest({ host, pathname: request.nextUrl.pathname, opsHost });
  // Host khách không bao giờ thấy /ops, /api/ops; host vận hành không phục vụ gì ngoài khu vận hành (ADR-024).
  if (decision === 'not-found') return notFoundResponse(isOpsHost(host, opsHost));
  if (decision === 'redirect-ops-home') return NextResponse.redirect(new URL('/ops', request.url));
  const ops = decision === 'pass-ops';

  const supabaseUrl = process.env.SUPABASE_URL ?? rawWebPublicEnv()['NEXT_PUBLIC_SUPABASE_URL'];
  const refreshed = ops
    ? await refreshOpsSession(request, {
        url: supabaseUrl,
        anonKey: process.env.SUPABASE_ANON_KEY ?? rawWebPublicEnv()['NEXT_PUBLIC_SUPABASE_ANON_KEY'],
        isProduction: process.env.NODE_ENV === 'production',
      })
    : [];

  const nonce = btoa(crypto.randomUUID());
  const csp = buildCsp(
    nonce,
    process.env.NODE_ENV === 'development',
    sentryDsn(),
    supabaseUrl,
    ops,
  );

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('Content-Security-Policy', csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set('Content-Security-Policy', csp);
  if (ops) {
    response.headers.set('X-Robots-Tag', 'noindex, nofollow');
    response.headers.set('Cache-Control', 'no-store');
    response.headers.set('Referrer-Policy', 'no-referrer');
    for (const c of refreshed) response.cookies.set(c.name, c.value, c.options);
  }
  return response;
}

export const config = {
  matcher: [
    {
      source: '/((?!_next/static|_next/image|favicon.ico).*)',
      missing: [{ type: 'header', key: 'next-router-prefetch' }],
    },
  ],
};
