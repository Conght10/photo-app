import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ANONYMOUS_HANDLERS, OPERATOR_HANDLERS } from './handlers';
import * as H from './handlers';
import { createOpsRoute } from './route-factory';
import { MEDIA, OPS_HOST, UID, fakeDeps, req, type FakeOpts } from './test-helpers';

type Case = {
  handler: {
    name: string;
    minRole?: 'admin' | 'moderator' | undefined;
    minAal?: 'aal1' | 'aal2' | undefined;
  };
  method: 'GET' | 'POST';
  path: string;
  params?: Record<string, string>;
};
const CASES: Case[] = [
  { handler: H.mfaEnrollHandler, method: 'POST', path: '/api/ops/auth/mfa/enroll' },
  { handler: H.mfaVerifyHandler, method: 'POST', path: '/api/ops/auth/mfa/verify' },
  { handler: H.queueHandler, method: 'GET', path: '/api/ops/media/queue' },
  {
    handler: H.mediaDetailHandler,
    method: 'GET',
    path: `/api/ops/media/${MEDIA}`,
    params: { id: MEDIA },
  },
  {
    handler: H.mediaPreviewHandler,
    method: 'GET',
    path: `/api/ops/media/${MEDIA}/preview`,
    params: { id: MEDIA },
  },
  {
    handler: H.mediaDecisionHandler,
    method: 'POST',
    path: `/api/ops/media/${MEDIA}/decision`,
    params: { id: MEDIA },
  },
  { handler: H.mediaBatchHandler, method: 'POST', path: '/api/ops/media/batch-decision' },
  {
    handler: H.claimHandler,
    method: 'POST',
    path: '/api/ops/moderation-items/1/claim',
    params: { id: '1' },
  },
  { handler: H.appealsHandler, method: 'GET', path: '/api/ops/appeals' },
  {
    handler: H.appealDecisionHandler,
    method: 'POST',
    path: '/api/ops/appeals/1/decision',
    params: { id: '1' },
  },
  { handler: H.catalogListHandler, method: 'GET', path: '/api/ops/catalog?kind=regions' },
  { handler: H.catalogUpsertHandler, method: 'POST', path: '/api/ops/catalog' },
  { handler: H.auditListHandler, method: 'GET', path: '/api/ops/audit' },
  { handler: H.verificationsListHandler, method: 'GET', path: '/api/ops/verifications' },
  {
    handler: H.verificationFileHandler,
    method: 'GET',
    path: `/api/ops/verifications/${MEDIA}/file`,
    params: { id: MEDIA },
  },
  {
    handler: H.verificationDecisionHandler,
    method: 'POST',
    path: `/api/ops/verifications/${MEDIA}/decision`,
    params: { id: MEDIA },
  },
  { handler: H.verificationRevokeHandler, method: 'POST', path: '/api/ops/verifications/revoke' },
  { handler: H.reportsListHandler, method: 'GET', path: '/api/ops/reports' },
  {
    handler: H.reportResolveHandler,
    method: 'POST',
    path: `/api/ops/reports/${MEDIA}/resolve`,
    params: { id: MEDIA },
  },
  { handler: H.actionApplyHandler, method: 'POST', path: '/api/ops/moderation-actions' },
  {
    handler: H.actionRevokeHandler,
    method: 'POST',
    path: '/api/ops/moderation-actions/1/revoke',
    params: { id: '1' },
  },
  {
    handler: H.reviewActionHandler,
    method: 'POST',
    path: `/api/ops/reviews/${MEDIA}/action`,
    params: { id: MEDIA },
  },
  { handler: H.suspensionHandler, method: 'POST', path: '/api/ops/suspensions' },
  {
    handler: H.evidenceHandler,
    method: 'POST',
    path: `/api/ops/bookings/${MEDIA}/evidence`,
    params: { id: MEDIA },
  },
];

async function call(c: Case, opts: FakeOpts, init: Parameters<typeof req>[2] = {}) {
  const { deps, rpc } = fakeDeps(opts);
  const run = createOpsRoute(async () => deps).route(c.handler as never) as (
    r: Request,
    ctx?: { params: Promise<Record<string, string>> },
  ) => Promise<Response>;
  const res = await run(
    req(c.method, c.path, init),
    c.params ? { params: Promise.resolve(c.params) } : undefined,
  );
  return { res, rpc, deps };
}

describe('every operator handler is covered by the 401/403 matrix', () => {
  it('CASES lists exactly the registered handlers', () => {
    expect(CASES.map((c) => c.handler.name).sort()).toEqual(
      OPERATOR_HANDLERS.map((h) => h.name).sort(),
    );
  });

  for (const c of CASES) {
    describe(c.handler.name, () => {
      it('404 on the main host', async () => {
        const { res, rpc } = await call(c, {}, { host: 'example.com' });
        expect(res.status).toBe(404);
        expect(rpc).not.toHaveBeenCalled();
      });
      it('401 without a session', async () => {
        const { res, rpc } = await call(c, { session: null });
        expect(res.status).toBe(401);
        expect(rpc).not.toHaveBeenCalled();
      });
      it('403 when the user is not an operator (and no data RPC runs)', async () => {
        const { res, rpc } = await call(c, { role: null });
        expect(res.status).toBe(403);
        expect(rpc.mock.calls.every(([fn]) => fn === 'admin_get_operator_role')).toBe(true);
      });
      it('401 MFA_REQUIRED on aal1 unless this is an MFA endpoint', async () => {
        const { res } = await call(c, { session: { uid: UID, aal: 'aal1' } });
        if (c.handler.minAal === 'aal1') expect(res.status).not.toBe(401);
        else {
          expect(res.status).toBe(401);
          expect(((await res.json()) as { error: { code: string } }).error.code).toBe(
            'MFA_REQUIRED',
          );
        }
      });
      if (c.method === 'POST') {
        it('403 BAD_ORIGIN without a same-origin Origin header', async () => {
          const { res } = await call(
            c,
            { role: 'admin' },
            { origin: 'https://evil.example', body: {} },
          );
          expect(res.status).toBe(403);
          expect(((await res.json()) as { error: { code: string } }).error.code).toBe('BAD_ORIGIN');
        });
      }
      if (c.handler.minRole === 'admin') {
        it('403 ROLE_FORBIDDEN for a moderator', async () => {
          const { res } = await call(c, { role: 'moderator' }, { body: {} });
          expect(res.status).toBe(403);
          expect(((await res.json()) as { error: { code: string } }).error.code).toBe(
            'ROLE_FORBIDDEN',
          );
        });
      } else if (c.handler.minAal !== 'aal1') {
        it('is reachable by a moderator (not admin-gated): invalid input gives 400, never 403', async () => {
          const { res } = await call(c, { role: 'moderator' }, { body: {} });
          expect([401, 403, 404]).not.toContain(res.status);
        });
      }
    });
  }
});

describe('operator revoked mid-request', () => {
  it('maps the RPC 403 (OPERATOR_REQUIRED) to 403 instead of 500', async () => {
    const { RpcError } = await import('../server/postgrest');
    const queueCase = CASES.find((c) => c.handler.name === 'media.queue') as Case;
    const { res } = await call(queueCase, {
      rpc: async (fn) => {
        if (fn === 'admin_get_operator_role') return 'moderator';
        throw new RpcError(403);
      },
    });
    expect(res.status).toBe(403);
  });
});

describe('anonymous handlers (login/logout)', () => {
  const run = (
    h: (typeof ANONYMOUS_HANDLERS)[number],
    opts: FakeOpts,
    init: Parameters<typeof req>[2] = {},
  ) => {
    const { deps, rpc, auth } = fakeDeps(opts);
    const route = createOpsRoute(async () => deps).anonymousRoute(h);
    return { go: () => route(req('POST', '/api/ops/auth/x', init)), rpc, auth };
  };

  it('404 on the main host and 403 on cross-origin writes', async () => {
    for (const h of ANONYMOUS_HANDLERS) {
      expect((await run(h, {}, { host: 'example.com', body: {} }).go()).status).toBe(404);
      expect((await run(h, {}, { origin: 'https://evil.example', body: {} }).go()).status).toBe(
        403,
      );
    }
  });

  it('login: validates the body, then signs in; non-operators are signed out with the same 401 as a bad password', async () => {
    expect(
      (await run(H.loginHandler, {}, { body: { email: 'x', password: '' } }).go()).status,
    ).toBe(400);
    const good = run(
      H.loginHandler,
      { role: 'moderator' },
      { body: { email: 'op@example.com', password: 'pw' } },
    );
    const ok = await good.go();
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ next: '/ops/mfa' });

    const stranger = run(
      H.loginHandler,
      { role: null },
      { body: { email: 'user@example.com', password: 'pw' } },
    );
    const res = await stranger.go();
    expect(res.status).toBe(401);
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe(
      'INVALID_CREDENTIALS',
    );
    expect(stranger.auth.signOut).toHaveBeenCalled();

    const bad = run(
      H.loginHandler,
      { signIn: null },
      { body: { email: 'op@example.com', password: 'nope' } },
    );
    expect(((await (await bad.go()).json()) as { error: { code: string } }).error.code).toBe(
      'INVALID_CREDENTIALS',
    );
  });

  it('never echoes credentials or tokens in any response', async () => {
    const r = run(
      H.loginHandler,
      { signIn: null },
      { body: { email: 'op@example.com', password: 'secret-pw-123' } },
    );
    const text = await (await r.go()).text();
    expect(text).not.toContain('secret-pw-123');
    expect(text).not.toContain('op@example.com');
  });
});

describe('MFA endpoints', () => {
  const mfa = (h: typeof H.mfaEnrollHandler, opts: FakeOpts, body?: unknown) => {
    const { deps, auth } = fakeDeps(opts);
    const route = createOpsRoute(async () => deps).route(h);
    return {
      auth,
      go: () => route(req('POST', '/api/ops/auth/mfa', body === undefined ? {} : { body })),
    };
  };

  it('enrol refuses when a verified TOTP factor already exists (password alone cannot add one)', async () => {
    const r = mfa(H.mfaEnrollHandler, { session: { uid: UID, aal: 'aal1' }, verifiedFactor: 'f1' });
    expect((await r.go()).status).toBe(409);
    expect(r.auth.enrollTotp).not.toHaveBeenCalled();
  });

  it('enrol returns the QR and secret for an operator without a factor', async () => {
    const r = mfa(H.mfaEnrollHandler, { session: { uid: UID, aal: 'aal1' } });
    const res = await r.go();
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toMatchObject({ factorId: UID, secret: 'ABC' });
  });

  it('verify validates the 6-digit code and reports wrong codes without leaking details', async () => {
    const aal1 = { session: { uid: UID, aal: 'aal1' as const } };
    expect((await mfa(H.mfaVerifyHandler, aal1, { factorId: UID, code: '12' }).go()).status).toBe(
      400,
    );
    const ok = await mfa(H.mfaVerifyHandler, aal1, { factorId: UID, code: '123456' }).go();
    expect(await ok.json()).toEqual({ next: '/ops/media' });
    const { deps, auth } = fakeDeps(aal1);
    (auth.verifyTotp as ReturnType<typeof import('vitest').vi.fn>).mockResolvedValueOnce(false);
    const wrong = await createOpsRoute(async () => deps).route(H.mfaVerifyHandler)(
      req('POST', '/api/ops/auth/mfa/verify', { body: { factorId: UID, code: '123456' } }),
    );
    expect(wrong.status).toBe(400);
    expect(((await wrong.json()) as { error: { code: string } }).error.code).toBe('INVALID_CODE');
  });
});

describe('route files cannot bypass the guard', () => {
  const root = join(__dirname, '../../app/api/ops');
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (name === 'route.ts') files.push(p);
    }
  };
  walk(root);

  it('finds the route files', () => {
    expect(files.length).toBe(25);
  });

  it('every exported method is wrapped by route() / anonymousRoute()', () => {
    for (const f of files) {
      const src = readFileSync(f, 'utf8');
      const exported = [
        ...src.matchAll(/export (?:const|async function|function) (GET|POST|PUT|PATCH|DELETE)\b/g),
      ];
      expect(exported.length, f).toBeGreaterThan(0);
      for (const m of exported)
        expect(src, f).toMatch(new RegExp(`export const ${m[1]} = (route|anonymousRoute)\\(`));
    }
  });

  it('OPS_HOST sanity', () => {
    expect(OPS_HOST).toBe('ops.example.com');
  });
});
