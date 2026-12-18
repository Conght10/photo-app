export type ApiOutcome<T> =
  { ok: true; data: T } | { ok: false; status: number; code: string; detail?: string };

/** fetch JSON cho UI vận hành (cùng origin, cookie HttpOnly). 401 → quay về đăng nhập/MFA. Không log gì. */
export async function opsFetch<T>(
  path: string,
  init?: { method?: 'GET' | 'POST'; body?: unknown },
): Promise<ApiOutcome<T>> {
  try {
    const hasBody = init?.body !== undefined;
    const res = await fetch(path, {
      method: init?.method ?? 'GET',
      ...(hasBody
        ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(init.body) }
        : {}),
      cache: 'no-store',
      credentials: 'same-origin',
    });
    const json = (await res.json().catch(() => null)) as unknown;
    if (res.ok) return { ok: true, data: json as T };
    const err = (json as { error?: { code?: string; detail?: string } } | null)?.error;
    if (res.status === 401 && err?.code === 'UNAUTHENTICATED') window.location.assign('/ops/login');
    if (res.status === 401 && err?.code === 'MFA_REQUIRED') window.location.assign('/ops/mfa');
    return {
      ok: false,
      status: res.status,
      code: err?.code ?? 'INTERNAL',
      ...(err?.detail ? { detail: err.detail } : {}),
    };
  } catch {
    return { ok: false, status: 0, code: 'INTERNAL' };
  }
}

import { opsStrings } from '../strings/ops';
export function errorText(code: string, detail?: string): string {
  const e = opsStrings.common.errors;
  return (detail && e[detail]) || e[code] || e['generic'] || '';
}
