import { ERROR_HTTP_STATUS } from '@shotbook/shared';
import type { ApiResult } from './result';

/** Mọi phản hồi API công khai: không cache (dữ liệu theo token/giờ trống thay đổi liên tục). */
const NO_STORE = { 'Cache-Control': 'no-store' };

export function toResponse<T>(result: ApiResult<T>): Response {
  if (result.ok)
    return Response.json(result.data, { status: result.status ?? 200, headers: NO_STORE });
  // Lỗi chỉ có mã ổn định; câu tiếng Việt nằm ở client (docs/04).
  return Response.json(
    { error: { code: result.code } },
    { status: ERROR_HTTP_STATUS[result.code], headers: NO_STORE },
  );
}

/** Lỗi bất ngờ (DB/mạng) → 500 INTERNAL, không lộ chi tiết; không ghi PII ra log. */
export async function handle<T>(run: () => Promise<ApiResult<T>>): Promise<Response> {
  try {
    return toResponse(await run());
  } catch {
    return toResponse({ ok: false, code: 'INTERNAL' });
  }
}

/** Giới hạn thân request (docs/04: ≤ 10 KB) trước khi parse JSON. */
export const MAX_BODY_BYTES = 10 * 1024;

export async function readJsonBody(request: Request): Promise<unknown> {
  const declared = Number(request.headers.get('content-length') ?? '0');
  if (declared > MAX_BODY_BYTES) return undefined;
  const text = await request.text();
  if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) return undefined;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}
