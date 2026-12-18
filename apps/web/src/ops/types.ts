import type { Rpc } from '../server/postgrest';

export type OpsRole = 'moderator' | 'admin';
export type Aal = 'aal1' | 'aal2';

/** Phiên đã được Supabase Auth xác thực phía server (không phải đọc cookie thô). */
export type OpsSession = { uid: string; aal: Aal };

export type Operator = { uid: string; role: OpsRole };

export type TotpEnrollment = { factorId: string; qrCode: string; secret: string };

/** Cổng tới Supabase Auth (cookie phiên theo host vận hành). Bản thật: auth-port.ts; test dùng bản giả. */
export interface OpsAuthPort {
  session(): Promise<OpsSession | null>;
  /** null = sai thông tin đăng nhập (không phân biệt email sai / mật khẩu sai). */
  signIn(email: string, password: string): Promise<OpsSession | null>;
  signOut(): Promise<void>;
  verifiedTotpFactorId(): Promise<string | null>;
  enrollTotp(): Promise<TotpEnrollment | null>;
  verifyTotp(factorId: string, code: string): Promise<boolean>;
}

/** Supabase Storage bằng service_role — chỉ dùng sau khi qua kiểm tra operator. */
export interface OpsStorage {
  signedUrl(bucket: string, path: string, expiresInSeconds: number): Promise<string | null>;
  copy(srcBucket: string, srcPath: string, dstBucket: string, dstPath: string): Promise<boolean>;
  remove(bucket: string, paths: string[]): Promise<void>;
}

export type OpsDeps = {
  auth: OpsAuthPort;
  rpc: Rpc;
  storage: OpsStorage;
  /** Đã chuẩn hoá; undefined = khu vận hành tắt. */
  opsHost: string | undefined;
};
