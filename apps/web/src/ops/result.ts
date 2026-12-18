import { ERROR_HTTP_STATUS, isErrorCode, type ErrorCode } from '@shotbook/shared';

/** Kết quả một thao tác vận hành: dữ liệu, hoặc mã lỗi ổn định (+ chi tiết cố định, không PII). */
export type OpsResult<T> =
  { ok: true; data: T } | { ok: false; code: ErrorCode; detail?: string; codes?: string[] };

export const opsOk = <T>(data: T): OpsResult<T> => ({ ok: true, data });
export const opsFail = (code: ErrorCode, detail?: string): OpsResult<never> =>
  detail === undefined ? { ok: false, code } : { ok: false, code, detail };

/** Đọc `{ ok:false, error, detail?, codes? }` của RPC → OpsResult; lỗi lạ → INTERNAL. */
export function rpcFailure(raw: unknown): OpsResult<never> {
  const r = (raw ?? {}) as { error?: unknown; detail?: unknown; codes?: unknown };
  const code = isErrorCode(r.error) ? r.error : 'INTERNAL';
  const out: OpsResult<never> = { ok: false, code };
  if (typeof r.detail === 'string' && /^[A-Z0-9_]{1,40}$/.test(r.detail)) out.detail = r.detail;
  if (Array.isArray(r.codes))
    out.codes = r.codes.filter(
      (c): c is string => typeof c === 'string' && /^[A-Z0-9_]{1,40}$/.test(c),
    );
  return out;
}

export const isRpcOk = (raw: unknown): raw is { ok: true } =>
  typeof raw === 'object' && raw !== null && (raw as { ok?: unknown }).ok === true;

const NO_STORE = { 'Cache-Control': 'no-store' };

export function jsonOf<T>(result: OpsResult<T>, successStatus = 200): Response {
  if (result.ok) return Response.json(result.data, { status: successStatus, headers: NO_STORE });
  const error: Record<string, unknown> = { code: result.code };
  if (result.detail) error['detail'] = result.detail;
  if (result.codes?.length) error['codes'] = result.codes;
  return Response.json({ error }, { status: ERROR_HTTP_STATUS[result.code], headers: NO_STORE });
}

export function failureResponse(status: number, code: string): Response {
  return Response.json({ error: { code } }, { status, headers: NO_STORE });
}
