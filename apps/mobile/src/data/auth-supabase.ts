import type { AuthError as SupabaseAuthError, Session } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';
import type { Db } from '@/lib/supabase';
import type { AuthResult, AuthService, AuthState, AuthUser, ReauthOptions } from './auth-types';

/**
 * Đăng nhập thật qua Supabase Auth: OTP email (mã 6 số) và Google OAuth + PKCE trong trình duyệt
 * hệ thống (ADR-018). Phiên lưu ở SecureStore (lib/supabase.ts). Thông báo lỗi trung tính: không cho
 * biết email đã có tài khoản hay chưa.
 */

function toUser(session: Session): AuthUser {
  const u = session.user;
  const meta: Record<string, unknown> = u.user_metadata;
  const fullName = typeof meta['full_name'] === 'string' ? meta['full_name'] : null;
  return {
    id: u.id,
    email: u.email ?? null,
    fullName,
    providers: (u.identities ?? []).map((i) => i.provider),
  };
}

function toError(e: SupabaseAuthError | null): AuthResult {
  if (!e) return { ok: true };
  if (e.status === 429) return { ok: false, error: 'RATE_LIMITED' };
  if (e.status === undefined || e.status === 0) return { ok: false, error: 'NETWORK' };
  return { ok: false, error: 'CODE_REJECTED' };
}

export function createSupabaseAuth(db: () => Db): AuthService {
  let state: AuthState = { status: 'loading', user: null };
  const listeners = new Set<() => void>();
  let started = false;
  const set = (session: Session | null) => {
    state = session
      ? { status: 'signedIn', user: toUser(session) }
      : { status: 'signedOut', user: null };
    listeners.forEach((l) => l());
  };

  /** BR-12: xác thực lại phải ra đúng người đang dùng; khác người → đăng xuất, không giữ phiên lạ. */
  async function checkSameUser(opts: ReauthOptions | undefined): Promise<AuthResult> {
    if (!opts?.expectUserId) return { ok: true };
    const { data } = await db().auth.getSession();
    if (data.session?.user.id === opts.expectUserId) return { ok: true };
    await db().auth.signOut();
    return { ok: false, error: 'WRONG_ACCOUNT' };
  }

  return {
    init() {
      if (started) return;
      started = true;
      void db()
        .auth.getSession()
        .then(({ data }) => set(data.session));
      db().auth.onAuthStateChange((_event, session) => set(session));
    },
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    async sendOtp(email, { createUser }) {
      try {
        const { error } = await db().auth.signInWithOtp({
          email,
          options: { shouldCreateUser: createUser },
        });
        // Email lạ khi xác thực lại cũng coi như đã gửi: không lộ email nào có tài khoản.
        if (error && error.status !== 429 && error.status !== undefined && !createUser)
          return { ok: true };
        return toError(error);
      } catch {
        return { ok: false, error: 'NETWORK' };
      }
    },

    async verifyOtp(email, code, opts) {
      try {
        const { error } = await db().auth.verifyOtp({ email, token: code, type: 'email' });
        const r = toError(error);
        return r.ok ? checkSameUser(opts) : r;
      } catch {
        return { ok: false, error: 'NETWORK' };
      }
    },

    async signInWithGoogle(opts) {
      try {
        if (Platform.OS === 'web') {
          // Bản web (xem thử): chuyển hẳn trang; supabase-js tự đổi ?code= khi quay lại.
          const { error } = await db().auth.signInWithOAuth({
            provider: 'google',
            options: { redirectTo: Linking.createURL('/') },
          });
          return toError(error);
        }
        const redirectTo = Linking.createURL('auth/callback');
        const { data, error } = await db().auth.signInWithOAuth({
          provider: 'google',
          options: { redirectTo, skipBrowserRedirect: true },
        });
        if (error) return toError(error);
        const res = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
        if (res.type !== 'success') return { ok: false, error: 'CANCELLED' };
        const url = new URL(res.url);
        const code = url.searchParams.get('code');
        if (!code) {
          // Người dùng bấm "Huỷ" ở màn đồng ý của Google → ?error=access_denied
          return { ok: false, error: url.searchParams.get('error') ? 'CANCELLED' : 'NETWORK' };
        }
        const exchanged = await db().auth.exchangeCodeForSession(code);
        const r = toError(exchanged.error);
        return r.ok ? checkSameUser(opts) : r;
      } catch {
        return { ok: false, error: 'NETWORK' };
      }
    },

    async signOut() {
      await db().auth.signOut();
    },

    async signOutEverywhere() {
      await db().auth.signOut({ scope: 'global' });
    },
  };
}
