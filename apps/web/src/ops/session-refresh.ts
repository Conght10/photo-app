import { createServerClient } from '@supabase/ssr';
import type { NextRequest } from 'next/server';
import { OPS_COOKIE_NAME, hardenOpsCookie } from './cookie-options';

export type RefreshedCookie = { name: string; value: string; options: Record<string, unknown> };

/**
 * Làm mới access token hết hạn ở proxy (host vận hành) để Server Component — vốn không ghi được cookie — luôn thấy phiên còn hạn.
 * Chỉ chạy khi request có cookie phiên vận hành. Trả danh sách cookie cần ghi (đã siết HttpOnly/SameSite/Secure).
 */
export async function refreshOpsSession(
  request: NextRequest,
  env: { url: string | undefined; anonKey: string | undefined; isProduction: boolean },
): Promise<RefreshedCookie[]> {
  if (!env.url || !env.anonKey) return [];
  if (!request.cookies.getAll().some((c) => c.name.startsWith(OPS_COOKIE_NAME))) return [];
  const out: RefreshedCookie[] = [];
  const client = createServerClient(env.url, env.anonKey, {
    cookieOptions: { name: OPS_COOKIE_NAME },
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        for (const { name, value, options } of list) {
          request.cookies.set(name, value);
          out.push({ name, value, options: hardenOpsCookie(options, env.isProduction) });
        }
      },
    },
  });
  try {
    await client.auth.getUser();
  } catch {
    // Auth không với tới được: để guard từng trang quyết định (sẽ coi như chưa đăng nhập).
  }
  return out;
}
