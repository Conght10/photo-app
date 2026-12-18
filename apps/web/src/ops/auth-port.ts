import 'server-only';
import { createServerClient } from '@supabase/ssr';
import type { OpsAuthPort, OpsSession, TotpEnrollment } from './types';
import { OPS_COOKIE_NAME, hardenOpsCookie } from './cookie-options';

export type CookieStore = {
  getAll(): { name: string; value: string }[];
  set(name: string, value: string, options?: Record<string, unknown>): void;
};

/**
 * Supabase Auth (anon key) với cookie phiên của host vận hành. Mỗi request một client (ssr yêu cầu).
 * `setAll` có thể bị Next từ chối khi gọi trong Server Component (chỉ route handler/proxy ghi được cookie) — bỏ qua im lặng;
 * proxy.ts làm mới phiên trước khi trang render.
 */
export function createOpsAuthPort(opts: {
  supabaseUrl: string;
  anonKey: string;
  cookies: CookieStore;
  isProduction: boolean;
}): OpsAuthPort {
  const client = createServerClient(opts.supabaseUrl, opts.anonKey, {
    cookieOptions: { name: OPS_COOKIE_NAME },
    cookies: {
      getAll: () => opts.cookies.getAll(),
      setAll: (list) => {
        try {
          for (const { name, value, options } of list)
            opts.cookies.set(name, value, hardenOpsCookie(options, opts.isProduction));
        } catch {
          // Server Component: không ghi được cookie.
        }
      },
    },
  });

  const currentSession = async (): Promise<OpsSession | null> => {
    // getUser() hỏi máy chủ Auth: phiên đã đăng xuất/thu hồi bị từ chối ngay, không chỉ dựa vào chữ ký JWT.
    const { data, error } = await client.auth.getUser();
    if (error || !data.user) return null;
    const level = await client.auth.mfa.getAuthenticatorAssuranceLevel();
    return { uid: data.user.id, aal: level.data?.currentLevel === 'aal2' ? 'aal2' : 'aal1' };
  };

  return {
    session: currentSession,
    async signIn(email, password) {
      const { error } = await client.auth.signInWithPassword({ email, password });
      if (error) return null;
      return currentSession();
    },
    async signOut() {
      await client.auth.signOut();
    },
    async verifiedTotpFactorId() {
      const { data, error } = await client.auth.mfa.listFactors();
      if (error) return null;
      return data.totp.find((f) => f.status === 'verified')?.id ?? null;
    },
    async enrollTotp(): Promise<TotpEnrollment | null> {
      const listed = await client.auth.mfa.listFactors();
      if (listed.error) return null;
      // Bỏ thiết lập dở dang trước đó (factor chưa verify) để tránh trùng tên.
      for (const f of listed.data.all.filter((x) => x.status === 'unverified'))
        await client.auth.mfa.unenroll({ factorId: f.id });
      const { data, error } = await client.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: 'shotbook-ops',
      });
      if (error || !data.totp) return null;
      return { factorId: data.id, qrCode: data.totp.qr_code, secret: data.totp.secret };
    },
    async verifyTotp(factorId, code) {
      const { error } = await client.auth.mfa.challengeAndVerify({ factorId, code });
      return !error;
    },
  };
}
