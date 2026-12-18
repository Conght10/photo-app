import { describe, expect, it } from 'vitest';
import {
  approveBatch,
  decideAppeal,
  decideMedia,
  issuePreview,
  PREVIEW_TTL_SECONDS,
} from './media-service';
import { createOpsRoute } from './route-factory';
import { mediaDecisionHandler, mediaPreviewHandler, mediaBatchHandler } from './handlers';
import { MEDIA, OWNER, UID, fakeDeps, req } from './test-helpers';
import type { Rpc } from '../server/postgrest';

const operator = { uid: UID, role: 'moderator' as const };
const review = (status = 'pending_review', flags: string[] = []) => ({
  ok: true,
  media: {
    id: MEDIA,
    kind: 'sample',
    status,
    hasPeople: false,
    subjectsConsent: false,
    createdAt: 't',
  },
  owner: { id: OWNER, verified: false },
  item: { itemId: 5, flags, status: 'pending' },
  history: [],
});

function rpcWith(handlers: Record<string, (args: Record<string, unknown>) => unknown>): Rpc {
  return async (fn, args) => {
    const h = handlers[fn];
    if (!h) throw new Error(`unexpected rpc ${fn}`);
    return h(args);
  };
}

describe('issuePreview (27 §3.3: URL ký ≤ 5 phút, mỗi lần xem ghi log)', () => {
  it('asks the RPC (which writes the audit row) before signing, with TTL ≤ 300 s', async () => {
    const calls: string[] = [];
    const { deps, storage } = fakeDeps({
      rpc: rpcWith({
        admin_issue_media_preview: () => {
          calls.push('rpc');
          return {
            ok: true,
            ownerId: OWNER,
            bucket: 'portfolio-incoming',
            path: `${OWNER}/${MEDIA}/derived/w1920.webp`,
          };
        },
      }),
    });
    (
      storage.signedUrl as unknown as {
        mockImplementation: (f: (...a: unknown[]) => Promise<string>) => void;
      }
    ).mockImplementation(async () => {
      calls.push('sign');
      return 'https://sb.example/signed';
    });
    const r = await issuePreview({ deps, operator }, MEDIA);
    expect(r).toEqual({ ok: true, data: { url: 'https://sb.example/signed', expiresIn: 300 } });
    expect(calls).toEqual(['rpc', 'sign']);
    expect(PREVIEW_TTL_SECONDS).toBeLessThanOrEqual(300);
    expect(storage.signedUrl).toHaveBeenCalledWith(
      'portfolio-incoming',
      `${OWNER}/${MEDIA}/derived/w1920.webp`,
      300,
    );
  });

  it('does not sign when the RPC refuses (purged / not found)', async () => {
    const { deps, storage } = fakeDeps({
      rpc: rpcWith({
        admin_issue_media_preview: () => ({
          ok: false,
          error: 'NOT_FOUND',
          detail: 'FILES_PURGED',
        }),
      }),
    });
    expect(await issuePreview({ deps, operator }, MEDIA)).toEqual({
      ok: false,
      code: 'NOT_FOUND',
      detail: 'FILES_PURGED',
    });
    expect(storage.signedUrl).not.toHaveBeenCalled();
  });

  it('GET handler returns the signed URL with no-store', async () => {
    const { deps } = fakeDeps({
      rpc: rpcWith({
        admin_get_operator_role: () => 'moderator',
        admin_issue_media_preview: () => ({
          ok: true,
          ownerId: OWNER,
          bucket: 'portfolio-incoming',
          path: 'a/b/derived/w1920.webp',
        }),
      }),
    });
    const route = createOpsRoute(async () => deps).route(mediaPreviewHandler);
    const res = await route(req('GET', `/api/ops/media/${MEDIA}/preview`), {
      params: Promise.resolve({ id: MEDIA }),
    });
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(((await res.json()) as { expiresIn: number }).expiresIn).toBe(300);
  });
});

describe('decideMedia', () => {
  it('approve: copies w480/w1080/w1920 to the public bucket BEFORE the RPC, with actor and reason', async () => {
    const order: string[] = [];
    const { deps, storage } = fakeDeps({
      rpc: rpcWith({
        admin_get_media_review: () => review(),
        admin_decide_media: (a) => {
          order.push('rpc');
          expect(a).toMatchObject({
            p_decision: 'approve',
            p_actor: UID,
            p_reason: 'Ảnh đạt tiêu chuẩn',
          });
          return { ok: true, status: 'approved' };
        },
      }),
    });
    (
      storage.copy as unknown as {
        mockImplementation: (f: (...a: unknown[]) => Promise<boolean>) => void;
      }
    ).mockImplementation(async () => {
      order.push('copy');
      return true;
    });
    const r = await decideMedia({ deps, operator }, MEDIA, {
      decision: 'approve',
      reason: 'Ảnh đạt tiêu chuẩn',
    });
    expect(r).toEqual({ ok: true, data: { status: 'approved' } });
    expect(order).toEqual(['copy', 'copy', 'copy', 'rpc']);
    expect(storage.copy).toHaveBeenCalledWith(
      'portfolio-incoming',
      `${OWNER}/${MEDIA}/derived/w1920.webp`,
      'portfolio-public',
      `${MEDIA}/w1920.webp`,
    );
  });

  it('approve: removes the public copies when the RPC fails (no unapproved file left public)', async () => {
    const { deps, storage } = fakeDeps({
      rpc: rpcWith({
        admin_get_media_review: () => review(),
        admin_decide_media: () => ({
          ok: false,
          error: 'INVALID_TRANSITION',
          detail: 'CLAIMED_BY_OTHER',
        }),
      }),
    });
    const r = await decideMedia({ deps, operator }, MEDIA, {
      decision: 'approve',
      reason: 'đạt tiêu chuẩn',
    });
    expect(r).toEqual({ ok: false, code: 'INVALID_TRANSITION', detail: 'CLAIMED_BY_OTHER' });
    expect(storage.remove).toHaveBeenCalledWith('portfolio-public', [
      `${MEDIA}/w480.webp`,
      `${MEDIA}/w1080.webp`,
      `${MEDIA}/w1920.webp`,
    ]);
  });

  it('approve: refuses non-pending media without copying anything', async () => {
    const { deps, storage } = fakeDeps({
      rpc: rpcWith({ admin_get_media_review: () => review('approved') }),
    });
    expect(
      await decideMedia({ deps, operator }, MEDIA, {
        decision: 'approve',
        reason: 'đạt tiêu chuẩn',
      }),
    ).toMatchObject({ ok: false, code: 'INVALID_TRANSITION' });
    expect(storage.copy).not.toHaveBeenCalled();
  });

  it('approve: a failed copy aborts before the RPC and cleans up', async () => {
    const { deps, rpc, storage } = fakeDeps({
      copyOk: false,
      rpc: rpcWith({ admin_get_media_review: () => review() }),
    });
    const r = await decideMedia({ deps, operator }, MEDIA, {
      decision: 'approve',
      reason: 'đạt tiêu chuẩn',
    });
    expect(r).toMatchObject({ ok: false, code: 'INTERNAL', detail: 'COPY_FAILED' });
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(storage.remove).toHaveBeenCalledWith('portfolio-public', []);
  });

  it('reject: passes the code, note and reason; never copies', async () => {
    const { deps, rpc, storage } = fakeDeps({
      rpc: rpcWith({ admin_decide_media: () => ({ ok: true, status: 'rejected' }) }),
    });
    const r = await decideMedia({ deps, operator }, MEDIA, {
      decision: 'reject',
      reasonCode: 'P09',
      note: 'khác',
      reason: 'không phù hợp',
    });
    expect(r.ok).toBe(true);
    expect(rpc).toHaveBeenCalledWith('admin_decide_media', {
      p_media_id: MEDIA,
      p_decision: 'reject',
      p_reason_code: 'P09',
      p_note: 'khác',
      p_actor: UID,
      p_reason: 'không phù hợp',
    });
    expect(storage.copy).not.toHaveBeenCalled();
  });
});

describe('POST /api/ops/media/:id/decision validation (zod at the boundary)', () => {
  const run = async (body: unknown) => {
    const { deps, rpc } = fakeDeps({
      rpc: rpcWith({
        admin_get_operator_role: () => 'moderator',
        admin_get_media_review: () => review(),
        admin_decide_media: () => ({ ok: true, status: 'x' }),
      }),
    });
    const route = createOpsRoute(async () => deps).route(mediaDecisionHandler);
    const res = await route(req('POST', `/api/ops/media/${MEDIA}/decision`, { body }), {
      params: Promise.resolve({ id: MEDIA }),
    });
    return { res, rpc };
  };

  it('requires a reason (>= 5 chars) for both decisions', async () => {
    for (const body of [
      { decision: 'approve' },
      { decision: 'approve', reason: '  ok ' },
      { decision: 'reject', reasonCode: 'P01' },
      { decision: 'reject', reasonCode: 'P01', reason: 'abc' },
    ]) {
      const { res, rpc } = await run(body);
      expect(res.status, JSON.stringify(body)).toBe(400);
      expect(rpc.mock.calls.map(([f]) => f)).toEqual(['admin_get_operator_role']);
    }
  });

  it('rejects unknown codes, hide/restore, P09 without a note, long notes and extra fields', async () => {
    for (const body of [
      { decision: 'reject', reasonCode: 'P10', reason: 'lý do hợp lệ' },
      { decision: 'reject', reasonCode: 'NOT_IMAGE', reason: 'lý do hợp lệ' },
      { decision: 'hide', reason: 'lý do hợp lệ' },
      { decision: 'reject', reasonCode: 'P09', reason: 'lý do hợp lệ' },
      { decision: 'reject', reasonCode: 'P09', note: '   ', reason: 'lý do hợp lệ' },
      { decision: 'reject', reasonCode: 'P01', note: 'x'.repeat(201), reason: 'lý do hợp lệ' },
      { decision: 'approve', reason: 'lý do hợp lệ', actor: 'someone-else' },
    ]) {
      expect((await run(body)).res.status, JSON.stringify(body)).toBe(400);
    }
  });

  it('rejects a non-uuid media id and an oversized body', async () => {
    const { deps } = fakeDeps();
    const route = createOpsRoute(async () => deps).route(mediaDecisionHandler);
    const bad = await route(
      req('POST', '/api/ops/media/x/decision', {
        body: { decision: 'approve', reason: 'lý do hợp lệ' },
      }),
      { params: Promise.resolve({ id: 'x' }) },
    );
    expect(bad.status).toBe(400);
    const big = await route(
      req('POST', `/api/ops/media/${MEDIA}/decision`, {
        body: { decision: 'approve', reason: 'x'.repeat(20000) },
      }),
      { params: Promise.resolve({ id: MEDIA }) },
    );
    expect(big.status).toBe(400);
  });

  it('accepts a valid approve and reject and always uses the session uid as p_actor', async () => {
    const a = await run({ decision: 'approve', reason: 'Ảnh đạt tiêu chuẩn' });
    expect(a.res.status).toBe(200);
    const r = await run({ decision: 'reject', reasonCode: 'P05', reason: 'Ảnh quá mờ' });
    expect(r.res.status).toBe(200);
    const call = r.rpc.mock.calls.find(([f]) => f === 'admin_decide_media');
    expect(call?.[1]).toMatchObject({ p_actor: UID });
  });
});

describe('approveBatch (X25)', () => {
  const ids = [
    MEDIA,
    '44444444-4444-4444-8444-444444444444',
    '55555555-5555-4555-8555-555555555555',
  ];

  it('copies only unflagged pending items, skips flagged ones, and sends only eligible ids to the RPC', async () => {
    let sent: unknown;
    const { deps, storage } = fakeDeps({
      rpc: rpcWith({
        admin_get_media_review: (a) =>
          a['p_media_id'] === ids[1]
            ? review('pending_review', ['DUP_OTHER_OWNER'])
            : a['p_media_id'] === ids[2]
              ? review('approved')
              : review(),
        admin_decide_media_batch: (a) => {
          sent = a;
          return { ok: true, results: [{ mediaId: MEDIA, ok: true }] };
        },
      }),
    });
    const r = await approveBatch({ deps, operator }, ids, 'Duyệt lô ảnh sạch');
    expect(r).toEqual({
      ok: true,
      data: {
        results: [
          { mediaId: MEDIA, ok: true },
          { mediaId: ids[1], ok: false, error: 'FLAGGED' },
          { mediaId: ids[2], ok: false, error: 'INVALID_TRANSITION' },
        ],
      },
    });
    expect(sent).toMatchObject({
      p_items: [{ mediaId: MEDIA }],
      p_decision: 'approve',
      p_actor: UID,
      p_reason: 'Duyệt lô ảnh sạch',
    });
    expect(storage.copy).toHaveBeenCalledTimes(3);
  });

  it('removes copies of items the DB then refuses (e.g. claimed by another operator)', async () => {
    const { deps, storage } = fakeDeps({
      rpc: rpcWith({
        admin_get_media_review: () => review(),
        admin_decide_media_batch: () => ({
          ok: true,
          results: [{ mediaId: MEDIA, ok: false, error: 'INVALID_TRANSITION' }],
        }),
      }),
    });
    await approveBatch({ deps, operator }, [MEDIA], 'Duyệt lô ảnh sạch');
    expect(storage.remove).toHaveBeenCalledWith(
      'portfolio-public',
      expect.arrayContaining([`${MEDIA}/w480.webp`]),
    );
  });

  it('handler caps at 50 ids, needs a reason and rejects duplicates', async () => {
    const { deps } = fakeDeps({
      rpc: rpcWith({
        admin_get_operator_role: () => 'moderator',
        admin_get_media_review: () => review('approved'),
      }),
    });
    const route = createOpsRoute(async () => deps).route(mediaBatchHandler);
    const post = (body: unknown) => route(req('POST', '/api/ops/media/batch-decision', { body }));
    const uuids = Array.from(
      { length: 51 },
      (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
    );
    expect((await post({ mediaIds: uuids, reason: 'Duyệt lô ảnh sạch' })).status).toBe(400);
    expect((await post({ mediaIds: [], reason: 'Duyệt lô ảnh sạch' })).status).toBe(400);
    expect((await post({ mediaIds: [MEDIA], reason: 'ok' })).status).toBe(400);
    expect((await post({ mediaIds: [MEDIA, MEDIA], reason: 'Duyệt lô ảnh sạch' })).status).toBe(
      400,
    );
    expect((await post({ mediaIds: uuids.slice(0, 50), reason: 'Duyệt lô ảnh sạch' })).status).toBe(
      200,
    );
  });
});

describe('decideAppeal', () => {
  it('upheld on a media appeal: server looks up the subject, copies derived to public, then decides; forceSameActor only for admin', async () => {
    let args: Record<string, unknown> = {};
    const { deps, storage } = fakeDeps({
      rpc: rpcWith({
        admin_get_appeal_subject: () => ({
          ok: true,
          appealId: 9,
          subjectType: 'media',
          status: 'open',
          mediaId: MEDIA,
          ownerId: OWNER,
        }),
        admin_decide_appeal: (a) => {
          args = a;
          return { ok: true, status: 'upheld' };
        },
      }),
    });
    const r = await decideAppeal({ deps, operator }, 9, {
      decision: 'upheld',
      reasonCode: 'P05',
      reason: 'Ảnh đạt tiêu chuẩn',
      forceSameActor: true,
    });
    expect(r.ok).toBe(true);
    expect(storage.copy).toHaveBeenCalledTimes(3);
    expect(args).toMatchObject({ p_appeal_id: 9, p_actor: UID, p_force_same_actor: false });
    await decideAppeal({ deps, operator: { uid: UID, role: 'admin' } }, 9, {
      decision: 'upheld',
      reasonCode: 'P05',
      reason: 'Ảnh đạt tiêu chuẩn',
      forceSameActor: true,
    });
    expect(args).toMatchObject({ p_force_same_actor: true });
  });

  it('rejected: no copy and no subject lookup', async () => {
    const { deps, storage, rpc } = fakeDeps({
      rpc: rpcWith({ admin_decide_appeal: () => ({ ok: true, status: 'rejected' }) }),
    });
    await decideAppeal({ deps, operator }, 9, {
      decision: 'rejected',
      reasonCode: 'P05',
      reason: 'Giữ nguyên quyết định',
    });
    expect(storage.copy).not.toHaveBeenCalled();
    expect(rpc).toHaveBeenCalledTimes(1);
  });
});
