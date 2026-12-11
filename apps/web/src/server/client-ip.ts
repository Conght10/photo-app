/**
 * IP khách cho rate limit. Sau Cloudflare (ADR-011) tin `cf-connecting-ip`; chạy trực tiếp (local) thì
 * lấy phần tử đầu của x-forwarded-for. Không bao giờ ghi IP thô vào log/DB (chỉ HMAC).
 */
export function clientIp(headers: Headers): string {
  const cf = headers.get('cf-connecting-ip');
  if (cf) return cf.trim();
  const xff = headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  if (xff) return xff;
  return headers.get('x-real-ip')?.trim() || 'unknown';
}
