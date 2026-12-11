const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

export type CaptchaVerifier = (token: string, ip: string) => Promise<boolean>;

/** Kiểm token Cloudflare Turnstile ở server (docs/14 T1). Lỗi mạng → coi như không qua. */
export function createTurnstileVerifier(
  secret: string,
  doFetch: typeof fetch = fetch,
): CaptchaVerifier {
  return async (token, ip) => {
    try {
      const body = new URLSearchParams({ secret, response: token });
      if (ip !== 'unknown') body.set('remoteip', ip);
      const res = await doFetch(VERIFY_URL, { method: 'POST', body, cache: 'no-store' });
      if (!res.ok) return false;
      const data: unknown = await res.json();
      return (
        typeof data === 'object' &&
        data !== null &&
        (data as { success?: unknown }).success === true
      );
    } catch {
      return false;
    }
  };
}
