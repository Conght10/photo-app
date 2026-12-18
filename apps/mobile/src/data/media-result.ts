import type { Database, Json } from '@shotbook/shared';
import type { Db } from '@/lib/supabase';

/**
 * Kết quả RPC của ảnh/hồ sơ công khai (docs/28 §5.1): `{ ok:false, error, detail?, codes? }`.
 * Tách khỏi RepoError của OwnerRepository vì cần `detail`/`codes` để chọn câu thông báo (UC-T02/T03).
 */
export type MediaError =
  | 'FORBIDDEN'
  | 'VALIDATION'
  | 'NOT_ELIGIBLE'
  | 'LIMIT_REACHED'
  | 'ALREADY_EXISTS'
  | 'WINDOW_CLOSED'
  | 'INVALID_TRANSITION'
  | 'NOT_FOUND'
  | 'REAUTH_REQUIRED'
  | 'RATE_LIMITED'
  | 'NETWORK';

export type MediaFailure = { error: MediaError; detail?: string; codes?: string[] };
export type MediaResult<T = undefined> = { ok: true; value: T } | ({ ok: false } & MediaFailure);

const KNOWN: readonly MediaError[] = [
  'FORBIDDEN',
  'VALIDATION',
  'NOT_ELIGIBLE',
  'LIMIT_REACHED',
  'ALREADY_EXISTS',
  'WINDOW_CLOSED',
  'INVALID_TRANSITION',
  'NOT_FOUND',
  'REAUTH_REQUIRED',
  'RATE_LIMITED',
];

export const failure = (
  error: MediaError,
  detail?: string,
  codes?: string[],
): MediaResult<never> => ({
  ok: false,
  error,
  ...(detail ? { detail } : {}),
  ...(codes && codes.length > 0 ? { codes } : {}),
});

export const okVoid: MediaResult = { ok: true, value: undefined };

/** Đổi JSON của RPC thành MediaResult. Mã lạ → VALIDATION (an toàn: không coi là thành công). */
export function parseMediaRpc(data: Json | null): MediaResult<Record<string, Json | undefined>> {
  if (data && typeof data === 'object' && !Array.isArray(data)) {
    if (data['ok'] === true) return { ok: true, value: data };
    const code = KNOWN.find((e) => e === data['error']);
    const detail = typeof data['detail'] === 'string' ? data['detail'] : undefined;
    const codes = Array.isArray(data['codes'])
      ? data['codes'].filter((c): c is string => typeof c === 'string')
      : undefined;
    return failure(code ?? 'VALIDATION', detail, codes);
  }
  return failure('VALIDATION');
}

type RpcName = keyof Database['public']['Functions'];

/** Gọi RPC owner_*; lỗi mạng/HTTP → NETWORK. Args thô: SQL là nơi kiểm tra cuối. */
export async function callRpc(db: Db, fn: RpcName, args: Record<string, unknown>) {
  try {
    const { data, error } = await db.rpc(fn, args as never);
    if (error) return failure('NETWORK');
    return parseMediaRpc(data as Json);
  } catch {
    return failure('NETWORK');
  }
}

/** Bỏ giá trị trả về (chỉ cần biết thành công hay lỗi nào). */
export const dropValue = (r: MediaResult<unknown>): MediaResult => (r.ok ? okVoid : r);

/** `blockedReasons` (mã còn thiếu để hiện Khám phá) từ kết quả RPC; không có → []. */
export function blockedReasonsOf(value: Record<string, Json | undefined>): string[] {
  const raw = value['blockedReasons'];
  return Array.isArray(raw) ? raw.filter((c): c is string => typeof c === 'string') : [];
}
