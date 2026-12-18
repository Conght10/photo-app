import 'server-only';
import { parseWebOpsEnv, parseWebServerEnv } from '@shotbook/shared';
import { cookies } from 'next/headers';
import { createRpc } from '../server/postgrest';
import { createOpsAuthPort } from './auth-port';
import { createOpsStorage } from './storage-rest';
import type { OpsDeps } from './types';

type CookieOpts = NonNullable<
  Extract<Parameters<Awaited<ReturnType<typeof cookies>>['set']>, [string, string, ...unknown[]]>[2]
>;

/**
 * Phụ thuộc thật của khu vận hành. `service_role` chỉ sống ở đây (server) và chỉ được dùng sau authorizeOperator.
 * Anon key dùng cho Supabase Auth (đăng nhập/MFA) — vốn công khai, an toàn nhờ RLS. Tạo mới cho từng request (cookie theo request).
 */
export async function getOpsDeps(): Promise<OpsDeps> {
  const env = parseWebServerEnv(process.env);
  const { opsHost } = parseWebOpsEnv(process.env);
  const store = await cookies();
  return {
    auth: createOpsAuthPort({
      supabaseUrl: env.supabaseUrl,
      anonKey: env.supabaseAnonKey,
      cookies: {
        getAll: () => store.getAll(),
        set: (name, value, options) => {
          store.set(name, value, { ...(options as CookieOpts) });
        },
      },
      isProduction: process.env.NODE_ENV === 'production',
    }),
    rpc: createRpc({ url: env.supabaseUrl, serviceKey: env.supabaseServiceRoleKey }),
    storage: createOpsStorage({ url: env.supabaseUrl, serviceKey: env.supabaseServiceRoleKey }),
    opsHost,
  };
}
