import type { AuthResult, AuthService, AuthState, ReauthOptions } from './auth-types';

const MOCK_USER_ID = 'mock-owner';

/**
 * Đăng nhập giả cho bản xem thử/test: mã "000000" mô phỏng mã sai, mã 6 số khác là đúng.
 * Không gửi email thật.
 */
export function createMockAuth(): AuthService & { reset(): void } {
  let state: AuthState = { status: 'signedOut', user: null };
  const listeners = new Set<() => void>();
  const set = (next: AuthState) => {
    state = next;
    listeners.forEach((l) => l());
  };
  const signIn = (
    email: string,
    fullName: string | null,
    provider: string,
    opts: ReauthOptions = {},
  ): AuthResult => {
    // Giống bản thật (BR-12): xác thực lại ra người khác → đăng xuất.
    if (opts.expectUserId !== undefined && opts.expectUserId !== MOCK_USER_ID) {
      set({ status: 'signedOut', user: null });
      return { ok: false, error: 'WRONG_ACCOUNT' };
    }
    set({
      status: 'signedIn',
      user: { id: MOCK_USER_ID, email, fullName, providers: [provider] },
    });
    return { ok: true };
  };

  return {
    init() {},
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    sendOtp: async () => ({ ok: true }),
    async verifyOtp(email, code, opts) {
      if (!/^\d{6}$/.test(code) || code === '000000') return { ok: false, error: 'CODE_REJECTED' };
      return signIn(email, null, 'email', opts);
    },
    signInWithGoogle: async (opts) => signIn('ban@gmail.com', 'Nguyễn An', 'google', opts),
    async signOut() {
      set({ status: 'signedOut', user: null });
    },
    async signOutEverywhere() {
      set({ status: 'signedOut', user: null });
    },
    reset() {
      set({ status: 'signedOut', user: null });
    },
  };
}
