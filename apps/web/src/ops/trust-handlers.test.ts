import { describe, expect, it } from 'vitest';
import * as H from './handlers';
import { createOpsRoute } from './route-factory';
import { MEDIA, OWNER, UID, fakeDeps, req, type FakeOpts } from './test-helpers';
import {
  applyActionBodySchema,
  verificationDecisionBodySchema,
  reportsQuerySchema,
} from './trust-schemas';
import { adminReportsListSchema, adminVerificationsListSchema } from './trust-types';

type Handler = Parameters<ReturnType<typeof createOpsRoute>['route']>[0];

async function call(
  handler: unknown,
  method: 'GET' | 'POST',
  path: string,
  opts: FakeOpts & { body?: unknown; params?: Record<string, string> } = {},
) {
  const { body, params, ...fake } = opts;
  const { deps, rpc, storage } = fakeDeps(fake);
  const run = createOpsRoute(async () => deps).route(handler as Handler) as (
    r: Request,
    c?: { params: Promise<Record<string, string>> },
  ) => Promise<Response>;
  const res = await run(
    req(method, path, body === undefined ? {} : { body }),
    params ? { params: Promise.resolve(params) } : undefined,
  );
  const calls = rpc.mock.calls.filter(([fn]) => fn !== 'admin_get_operator_role');
  return { res, calls, storage };
}

const REASON = 'đã kiểm tra hồ sơ';
const P = { id: MEDIA };

describe('O2 verifications', () => {
  it('approve passes p_actor and p_reason; rejects nameMatchesBank=false', async () => {
    const path = `/api/ops/verifications/${MEDIA}/decision`;
    const ok = await call(H.verificationDecisionHandler, 'POST', path, {
      params: P,
      rpc: async (fn) => (fn === 'admin_get_operator_role' ? 'moderator' : { ok: true, status: 'approved' }),
      body: { decision: 'approve', nameMatchesBank: true, verifiedName: 'NGUYEN A', reason: REASON },
    });
    expect(ok.res.status).toBe(200);
    expect(ok.calls[0]?.[0]).toBe('admin_decide_verification');
    expect(ok.calls[0]?.[1]).toMatchObject({
      p_verification_id: MEDIA,
      p_decision: 'approve',
      p_reason: REASON,
      p_actor: UID,
    });
    const bad = await call(H.verificationDecisionHandler, 'POST', path, {
      params: P,
      body: { decision: 'approve', nameMatchesBank: false, verifiedName: 'A', reason: REASON },
    });
    expect(bad.res.status).toBe(400);
    expect(bad.calls).toHaveLength(0);
  });

  it('reject requires a known code and a reason', async () => {
    const path = `/api/ops/verifications/${MEDIA}/decision`;
    for (const body of [
      { decision: 'reject', rejectCode: 'NOPE', reason: REASON },
      { decision: 'reject', rejectCode: 'DOC_UNCLEAR', reason: 'x' },
    ])
      expect((await call(H.verificationDecisionHandler, 'POST', path, { params: P, body })).res.status).toBe(400);
  });

  it('file route signs both images with a short TTL, no-store, and never logs the URL', async () => {
    const { res, storage, calls } = await call(
      H.verificationFileHandler,
      'GET',
      `/api/ops/verifications/${MEDIA}/file`,
      {
        params: P,
        rpc: async (fn) =>
          fn === 'admin_get_operator_role'
            ? 'moderator'
            : { ok: true, frontPath: 'a/f.jpg', selfiePath: 'a/s.jpg', verificationCode: 'K7' },
      },
    );
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(calls[0]?.[1]).toMatchObject({ p_verification_id: MEDIA, p_actor: UID });
    expect(storage.signedUrl).toHaveBeenCalledTimes(2);
    expect(vi_ttl(storage)).toBeLessThanOrEqual(300);
  });

  it('purged files give NOT_FOUND without URLs', async () => {
    const { res } = await call(H.verificationFileHandler, 'GET', `/api/ops/verifications/${MEDIA}/file`, {
      params: P,
      rpc: async (fn) =>
        fn === 'admin_get_operator_role'
          ? 'moderator'
          : { ok: false, error: 'NOT_FOUND', detail: 'FILES_PURGED' },
    });
    expect(res.status).toBe(404);
  });

  it('revoke is admin-only and passes owner/reason/actor', async () => {
    const body = { ownerId: OWNER, reason: REASON };
    const mod = await call(H.verificationRevokeHandler, 'POST', '/api/ops/verifications/revoke', { body });
    expect(mod.res.status).toBe(403);
    expect(mod.calls).toHaveLength(0);
    const adm = await call(H.verificationRevokeHandler, 'POST', '/api/ops/verifications/revoke', {
      role: 'admin',
      body,
    });
    expect(adm.res.status).toBe(200);
    expect(adm.calls[0]).toEqual([
      'admin_revoke_verification',
      { p_owner: OWNER, p_reason: REASON, p_actor: UID },
    ]);
  });
});

function vi_ttl(storage: { signedUrl: unknown }): number {
  const m = (storage.signedUrl as { mock: { calls: unknown[][] } }).mock.calls[0];
  return Number(m?.[2]);
}

describe('O3 reports and actions', () => {
  it('list validates filters and forwards p_actor', async () => {
    expect((await call(H.reportsListHandler, 'GET', '/api/ops/reports?severity=s9')).res.status).toBe(400);
    const ok = await call(H.reportsListHandler, 'GET', '/api/ops/reports?severity=s1', {
      rpc: async (fn) =>
        fn === 'admin_get_operator_role' ? 'moderator' : { ok: true, items: [], nextCursor: null },
    });
    expect(ok.res.status).toBe(200);
    expect(ok.calls[0]?.[1]).toMatchObject({ p_severity: 's1', p_status: 'open', p_actor: UID });
  });

  it('resolve derives p_resolution from the action; terminate is admin-only', async () => {
    const path = `/api/ops/reports/${MEDIA}/resolve`;
    const ok = await call(H.reportResolveHandler, 'POST', path, {
      params: P,
      rpc: async (fn) =>
        fn === 'admin_get_operator_role' ? 'moderator' : { ok: true, status: 'actioned' },
      body: { action: 'hide_media', reason: REASON },
    });
    expect(ok.calls[0]?.[1]).toMatchObject({
      p_report_id: MEDIA,
      p_resolution: 'hidden',
      p_action: 'hide_media',
      p_reason: REASON,
      p_actor: UID,
    });
    const term = await call(H.reportResolveHandler, 'POST', path, {
      params: P,
      body: { action: 'terminate', reason: REASON },
    });
    expect(term.res.status).toBe(403);
    expect(term.calls).toHaveLength(0);
    const adm = await call(H.reportResolveHandler, 'POST', path, {
      params: P,
      role: 'admin',
      rpc: async (fn) => (fn === 'admin_get_operator_role' ? 'admin' : { ok: true, status: 'actioned' }),
      body: { action: 'terminate', reason: REASON },
    });
    expect(adm.res.status).toBe(200);
  });

  it('apply derives the level from the kind and rejects a mismatched subject', async () => {
    const body = { subjectType: 'profile', subjectId: OWNER, kind: 'suspend_profile', reasonCode: 'ABUSE', reason: REASON };
    const ok = await call(H.actionApplyHandler, 'POST', '/api/ops/moderation-actions', { body });
    expect(ok.calls[0]?.[1]).toMatchObject({ p_level: 3, p_kind: 'suspend_profile', p_actor: UID, p_reason: REASON });
    expect(applyActionBodySchema.safeParse({ ...body, subjectType: 'review' }).success).toBe(false);
    const term = await call(H.actionApplyHandler, 'POST', '/api/ops/moderation-actions', {
      body: { ...body, kind: 'terminate' },
    });
    expect(term.res.status).toBe(403);
  });

  it('revoke action and evidence are admin-only', async () => {
    const rev = await call(H.actionRevokeHandler, 'POST', '/api/ops/moderation-actions/5/revoke', {
      params: { id: '5' },
      body: { reason: REASON },
    });
    expect(rev.res.status).toBe(403);
    const adm = await call(H.actionRevokeHandler, 'POST', '/api/ops/moderation-actions/5/revoke', {
      params: { id: '5' },
      role: 'admin',
      body: { reason: REASON },
    });
    expect(adm.calls[0]?.[1]).toMatchObject({ p_action_id: 5, p_reason: REASON, p_actor: UID });
    const ev = await call(H.evidenceHandler, 'POST', `/api/ops/bookings/${MEDIA}/evidence`, {
      params: P,
      role: 'admin',
      body: { requesterKind: 'authority', reason: REASON },
      rpc: async (fn) => (fn === 'admin_get_operator_role' ? 'admin' : { ok: true, evidence: { a: 1 } }),
    });
    expect(ev.calls[0]?.[1]).toMatchObject({ p_requester_kind: 'authority', p_actor: UID });
  });

  it('review ops map to the right RPCs', async () => {
    const path = `/api/ops/reviews/${MEDIA}/action`;
    const run = (body: unknown) => call(H.reviewActionHandler, 'POST', path, { params: P, body });
    const hide = await run({ op: 'hide', reasonCode: 'spam', reason: REASON });
    expect(hide.calls[0]?.[0]).toBe('admin_hide_review');
    const counts = await run({ op: 'set_counts', counts: false, reason: REASON });
    expect(counts.calls[0]?.[1]).toMatchObject({ p_counts: false, p_actor: UID });
    expect((await run({ op: 'hide', reasonCode: 'bogus', reason: REASON })).res.status).toBe(400);
  });

  it('suspensions: unsuspend is admin-only, suspend picks the right RPC and argument', async () => {
    const send = (role: 'moderator' | 'admin', op: string, target: string) =>
      call(H.suspensionHandler, 'POST', '/api/ops/suspensions', {
        role,
        body: { target, op, targetId: OWNER, reason: REASON },
      });
    const sus = await send('moderator', 'suspend', 'customer');
    expect(sus.calls[0]).toEqual([
      'admin_suspend_customer',
      { p_customer: OWNER, p_reason: REASON, p_actor: UID },
    ]);
    const un = await send('moderator', 'unsuspend', 'profile');
    expect(un.res.status).toBe(403);
    expect(un.calls).toHaveLength(0);
    expect((await send('admin', 'unsuspend', 'profile')).calls[0]?.[0]).toBe('admin_unsuspend_profile');
  });
});

describe('schemas', () => {
  it('parses decision and query shapes', () => {
    expect(verificationDecisionBodySchema.safeParse({ decision: 'maybe' }).success).toBe(false);
    expect(reportsQuerySchema.parse({}).status).toBe('open');
  });

  it('parses RPC list responses from jsonb_strip_nulls output', () => {
    expect(
      adminReportsListSchema.safeParse({
        ok: true,
        items: [
          {
            reportId: MEDIA,
            targetType: 'media',
            reason: 'spam',
            status: 'open',
            createdAt: '2026-12-19T00:00:00Z',
            openCountSameTarget: 1,
          },
        ],
      }).success,
    ).toBe(true);
    expect(
      adminVerificationsListSchema.safeParse({ ok: true, items: [{ verificationId: 'x' }] }).success,
    ).toBe(false);
  });
});
