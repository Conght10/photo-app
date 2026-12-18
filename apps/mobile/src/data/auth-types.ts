export type AuthUser = {
  id: string;
  email: string | null;
  /** Tên từ Google (user_metadata.full_name) để điền sẵn ở M2; null với đăng nhập email. */
  fullName: string | null;
  /** Nhà cung cấp đã liên kết, vd. ['email', 'google'] — để M9 biết có thể xác thực lại bằng Google. */
  providers: string[];
};

export type AuthState =
  | { status: 'loading'; user: null }
  | { status: 'signedOut'; user: null }
  | { status: 'signedIn'; user: AuthUser };

export type AuthError =
  | 'CODE_REJECTED'
  | 'RATE_LIMITED'
  | 'NETWORK'
  | 'CANCELLED'
  /** Xác thực lại (BR-12) nhưng ra tài khoản khác → đã đăng xuất để an toàn. */
  | 'WRONG_ACCOUNT';

export type AuthResult = { ok: true } | { ok: false; error: AuthError };

export type ReauthOptions = { expectUserId?: string };

export interface AuthService {
  /** Đọc phiên đã lưu + lắng nghe thay đổi. Gọi một lần khi app mở. */
  init(): void;
  getState(): AuthState;
  subscribe(listener: () => void): () => void;
  /** createUser=false khi xác thực lại: không tạo tài khoản mới cho email lạ. */
  sendOtp(email: string, opts: { createUser: boolean }): Promise<AuthResult>;
  verifyOtp(email: string, code: string, opts?: ReauthOptions): Promise<AuthResult>;
  signInWithGoogle(opts?: ReauthOptions): Promise<AuthResult>;
  signOut(): Promise<void>;
  /** Đăng xuất mọi máy (thu hồi mọi phiên của tài khoản, kể cả máy này). */
  signOutEverywhere(): Promise<void>;
}
