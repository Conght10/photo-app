import { NextResponse, type NextRequest } from 'next/server';
import { sentryConnectOrigin } from './src/lib/sentry-options';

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

export function buildCsp(
  nonce: string,
  isDev: boolean,
  sentryDsn?: string,
  supabaseUrl?: string,
): string {
  const sentryOrigin = sentryConnectOrigin(sentryDsn);
  const storageOrigin = supabaseStorageOrigin(supabaseUrl);
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' https://challenges.cloudflare.com${isDev ? " 'unsafe-eval'" : ''}`,
    // style attribute của React cần 'unsafe-inline' cho style (rủi ro thấp hơn nhiều so với script)
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data:${storageOrigin ? ` ${storageOrigin}` : ''}`,
    "font-src 'self'",
    `connect-src 'self'${sentryOrigin ? ` ${sentryOrigin}` : ''}`,
    'frame-src https://challenges.cloudflare.com',
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
  ].join('; ');
}

export function proxy(request: NextRequest): NextResponse {
  const nonce = btoa(crypto.randomUUID());
  const csp = buildCsp(
    nonce,
    process.env.NODE_ENV === 'development',
    process.env.NEXT_PUBLIC_SENTRY_DSN,
    process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL,
  );

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('Content-Security-Policy', csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set('Content-Security-Policy', csp);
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
