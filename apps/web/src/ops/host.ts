/**
 * Tách host vận hành khỏi host khách (ADR-024). Hàm thuần, chạy được trong proxy.ts (không import zod/shared).
 * `OPS_HOST` trống/sai định dạng → khu vận hành tắt hẳn (404 mọi nơi).
 */
const HOST_PATTERN = /^[a-z0-9]([a-z0-9.-]*[a-z0-9])?(:[0-9]{1,5})?$/;

export function normalizeOpsHost(raw: string | undefined | null): string | undefined {
  const value = raw?.trim().toLowerCase();
  return value && HOST_PATTERN.test(value) ? value : undefined;
}

/** Khớp cả `host:port` lẫn `host` (khi cấu hình không ghi port). */
export function isOpsHost(
  requestHost: string | null | undefined,
  opsHost: string | undefined,
): boolean {
  if (!opsHost || !requestHost) return false;
  const host = requestHost.trim().toLowerCase();
  if (host === opsHost) return true;
  return !opsHost.includes(':') && host.split(':')[0] === opsHost;
}

export function isOpsPath(pathname: string): boolean {
  return (
    pathname === '/ops' ||
    pathname.startsWith('/ops/') ||
    pathname === '/api/ops' ||
    pathname.startsWith('/api/ops/')
  );
}

/** Tệp tĩnh được phép trên host vận hành (robots chặn mọi bot). */
const OPS_STATIC = new Set(['/favicon.ico', '/robots.txt']);

export type GateDecision = 'pass-main' | 'pass-ops' | 'redirect-ops-home' | 'not-found';

/**
 * - Chưa cấu hình OPS_HOST: `/ops`, `/api/ops` → 404; còn lại như cũ.
 * - Host khách: `/ops`, `/api/ops` → 404.
 * - Host vận hành: chỉ `/ops/*`, `/api/ops/*` + tệp tĩnh; `/` chuyển về `/ops`; còn lại 404.
 */
export function gateRequest(input: {
  host: string | null | undefined;
  pathname: string;
  opsHost: string | undefined;
}): GateDecision {
  const onOps = isOpsHost(input.host, input.opsHost);
  const opsPath = isOpsPath(input.pathname);
  if (!onOps) return opsPath ? 'not-found' : 'pass-main';
  if (opsPath || OPS_STATIC.has(input.pathname)) return 'pass-ops';
  if (input.pathname === '/') return 'redirect-ops-home';
  return 'not-found';
}
