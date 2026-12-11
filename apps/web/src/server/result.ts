import type { ErrorCode } from '@shotbook/shared';

/** Kết quả của một thao tác công khai: dữ liệu, hoặc mã lỗi ổn định (docs/04 "Mã lỗi"). */
export type ApiResult<T> = { ok: true; data: T; status?: number } | { ok: false; code: ErrorCode };

export const ok = <T>(data: T, status?: number): ApiResult<T> =>
  status === undefined ? { ok: true, data } : { ok: true, data, status };
export const fail = (code: ErrorCode): { ok: false; code: ErrorCode } => ({ ok: false, code });
