import { isOpsHost } from './host';
import type { Aal, Operator, OpsDeps, OpsRole } from './types';

export type GuardFailure =
  | { ok: false; status: 404; code: 'NOT_FOUND' }
  | { ok: false; status: 401; code: 'UNAUTHENTICATED' | 'MFA_REQUIRED' }
  | { ok: false; status: 403; code: 'NOT_OPERATOR' | 'ROLE_FORBIDDEN' | 'BAD_ORIGIN' };

export type GuardResult = { ok: true; operator: Operator } | GuardFailure;

export type GuardOptions = {
  host: string | null;
  /** Mặc định `moderator` (moderator và admin đều qua); `admin` cho thao tác chỉ admin. */
  minRole?: OpsRole;
  /** Mặc định `aal2`. Chỉ trang/endpoint thiết lập MFA mới hạ xuống `aal1`. */
  minAal?: Aal;
};

/**
 * MỘT chỗ duy nhất kiểm quyền cho mọi trang và `/api/ops/*` (ADR-024):
 *   đúng host vận hành → phiên Auth hợp lệ (401) → đạt aal (401 MFA_REQUIRED) → có trong `operators`, chưa thu hồi (403) → đủ vai trò (403).
 * Thứ tự này không lộ ai là operator cho người chưa qua MFA. Vai trò đọc từ DB mỗi request nên thu hồi có hiệu lực ngay.
 */
export async function authorizeOperator(deps: OpsDeps, opts: GuardOptions): Promise<GuardResult> {
  if (!isOpsHost(opts.host, deps.opsHost)) return { ok: false, status: 404, code: 'NOT_FOUND' };

  const session = await deps.auth.session();
  if (!session) return { ok: false, status: 401, code: 'UNAUTHENTICATED' };
  if ((opts.minAal ?? 'aal2') === 'aal2' && session.aal !== 'aal2')
    return { ok: false, status: 401, code: 'MFA_REQUIRED' };

  const role = await deps.rpc('admin_get_operator_role', { p_user_id: session.uid });
  if (role !== 'moderator' && role !== 'admin')
    return { ok: false, status: 403, code: 'NOT_OPERATOR' };
  if ((opts.minRole ?? 'moderator') === 'admin' && role !== 'admin')
    return { ok: false, status: 403, code: 'ROLE_FORBIDDEN' };
  return { ok: true, operator: { uid: session.uid, role } };
}

/** CSRF thêm một lớp ngoài SameSite=Strict: thao tác ghi phải có Origin trùng host vận hành. */
export function sameOriginOk(request: Request): boolean {
  if (request.method === 'GET' || request.method === 'HEAD') return true;
  const origin = request.headers.get('origin');
  const host = request.headers.get('host');
  if (!origin || !host) return false;
  try {
    return new URL(origin).host.toLowerCase() === host.toLowerCase();
  } catch {
    return false;
  }
}
