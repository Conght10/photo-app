import type { CookieOptions } from '@supabase/ssr';

/** Tiền tố cookie phiên vận hành; tách khỏi mọi cookie khác của web khách. */
export const OPS_COOKIE_NAME = 'sb-ops';

/**
 * Cookie phiên vận hành: host-only (KHÔNG đặt Domain → chỉ gửi tới đúng host vận hành), HttpOnly (mọi thao tác Auth làm phía server),
 * SameSite=Strict, Secure ở production.
 */
export function hardenOpsCookie(options: CookieOptions, isProduction: boolean): CookieOptions {
  const { domain, ...rest } = options;
  void domain;
  return { ...rest, path: '/', httpOnly: true, sameSite: 'strict', secure: isProduction };
}
