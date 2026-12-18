import { vi } from 'vitest';
import type { Rpc } from '../server/postgrest';
import type { Aal, OpsAuthPort, OpsDeps, OpsSession, OpsStorage } from './types';

export const OPS_HOST = 'ops.example.com';
export const UID = '11111111-1111-4111-8111-111111111111';
export const MEDIA = '22222222-2222-4222-8222-222222222222';
export const OWNER = '33333333-3333-4333-8333-333333333333';

export type FakeOpts = {
  session?: OpsSession | null;
  role?: 'moderator' | 'admin' | null;
  rpc?: Rpc;
  verifiedFactor?: string | null;
  signIn?: OpsSession | null;
  opsHost?: string | undefined;
  copyOk?: boolean;
};

export function fakeDeps(opts: FakeOpts = {}) {
  const session = opts.session === undefined ? { uid: UID, aal: 'aal2' as Aal } : opts.session;
  const role = opts.role === undefined ? 'moderator' : opts.role;
  const rpc = vi.fn<Rpc>(
    opts.rpc ??
      (async (fn) => {
        if (fn === 'admin_get_operator_role') return role;
        return { ok: true };
      }),
  );
  const auth: OpsAuthPort = {
    session: vi.fn(async () => session),
    signIn: vi.fn(async () =>
      opts.signIn === undefined ? { uid: UID, aal: 'aal1' as Aal } : opts.signIn,
    ),
    signOut: vi.fn(async () => undefined),
    verifiedTotpFactorId: vi.fn(async () => opts.verifiedFactor ?? null),
    enrollTotp: vi.fn(async () => ({
      factorId: UID,
      qrCode: 'data:image/svg+xml;utf-8,<svg/>',
      secret: 'ABC',
    })),
    verifyTotp: vi.fn(async () => true),
  };
  const storage: OpsStorage = {
    signedUrl: vi.fn(async (b, p, ttl) => `https://sb.example/sign/${b}/${p}?ttl=${ttl}`),
    copy: vi.fn(async () => opts.copyOk ?? true),
    remove: vi.fn(async () => undefined),
  };
  const deps: OpsDeps = {
    auth,
    rpc,
    storage,
    opsHost: 'opsHost' in opts ? opts.opsHost : OPS_HOST,
  };
  return { deps, rpc, auth, storage };
}

export function req(
  method: 'GET' | 'POST',
  path: string,
  init: { host?: string; origin?: string | null; body?: unknown } = {},
): Request {
  const host = init.host ?? OPS_HOST;
  const headers = new Headers({ host });
  const origin = init.origin === undefined ? `https://${host}` : init.origin;
  if (origin) headers.set('origin', origin);
  if (init.body !== undefined && method === 'POST') headers.set('content-type', 'application/json');
  return new Request(`https://${host}${path}`, {
    method,
    headers,
    ...(init.body !== undefined && method === 'POST' ? { body: JSON.stringify(init.body) } : {}),
  });
}
