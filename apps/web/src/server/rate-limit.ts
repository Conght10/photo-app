import type { Rpc } from './postgrest';

/** Giới hạn theo docs/04 §1. `windowS` tính bằng giây. */
export const RATE_LIMITS = {
  profileIp: { limit: 120, windowS: 60 },
  slotsIp: { limit: 60, windowS: 60 },
  bookingIp: { limit: 10, windowS: 3600 },
  bookingPhone: { limit: 5, windowS: 86_400 },
  bookingViewIp: { limit: 60, windowS: 60 },
  claimToken: { limit: 5, windowS: 3600 },
  icsIp: { limit: 30, windowS: 60 },
  reportIp: { limit: 5, windowS: 86_400 },
  // Khám phá (docs/28 §4.6): tìm kiếm 60/phút + 600/ngày theo IP; busy 30/phút.
  searchIp: { limit: 60, windowS: 60 },
  searchDayIp: { limit: 600, windowS: 86_400 },
  discoverBusyIp: { limit: 30, windowS: 60 },
} as const;

export type RateLimitName = keyof typeof RATE_LIMITS;
export type Limiter = (name: RateLimitName, subject: string) => Promise<boolean>;

/**
 * Khoá = HMAC-SHA256(secret, tên:đối tượng) — bảng rate_limits không chứa IP/SĐT/token thô (docs/15 §2).
 * Dùng Web Crypto để chạy được cả Node lẫn Cloudflare Workers.
 */
export async function rateLimitKey(secret: string, name: string, subject: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = new Uint8Array(
    await crypto.subtle.sign('HMAC', key, enc.encode(`${name}:${subject}`)),
  );
  const hex = Array.from(sig.slice(0, 16), (b) => b.toString(16).padStart(2, '0')).join('');
  return `${name}:${hex}`;
}

export function createLimiter(rpc: Rpc, secret: string): Limiter {
  return async (name, subject) => {
    const { limit, windowS } = RATE_LIMITS[name];
    const allowed = await rpc('system_rate_limit', {
      p_key: await rateLimitKey(secret, name, subject),
      p_limit: limit,
      p_window_seconds: windowS,
    });
    return allowed === true;
  };
}
