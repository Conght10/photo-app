import { describe, expect, it } from 'vitest';
import {
  dayBoundsVn,
  listAudit,
  listCatalog,
  redactAuditData,
  upsertCatalog,
} from './admin-service';
import { auditListHandler, catalogUpsertHandler } from './handlers';
import { createOpsRoute } from './route-factory';
import { UID, fakeDeps, req } from './test-helpers';
import type { Rpc } from '../server/postgrest';

const operator = { uid: UID, role: 'admin' as const };

describe('redactAuditData', () => {
  it('drops PII-ish keys and scrubs phone numbers / tokens inside strings, keeping ids', () => {
    const id = '33333333-3333-4333-8333-333333333333';
    const out = redactAuditData({
      mediaId: id,
      phone: '+84912345678',
      publicToken: 'abc',
      note: 'gọi 0912 345 678 nhé',
      nested: { bankAccountNo: '123456789', ok: 1, deep: { x: { y: 1 } } },
    }) as Record<string, unknown>;
    expect(out['mediaId']).toBe(id);
    expect(out).not.toHaveProperty('phone');
    expect(out).not.toHaveProperty('publicToken');
    expect(String(out['note'])).not.toMatch(/0912/);
    expect(out['nested']).toEqual({ ok: 1, deep: '[...]' });
  });
});

describe('dayBoundsVn', () => {
  it('uses Asia/Ho_Chi_Minh day boundaries and an exclusive upper bound', () => {
    expect(dayBoundsVn('2026-12-18', '2026-12-18')).toEqual({
      from: '2026-12-18T00:00:00+07:00',
      to: '2026-12-18T17:00:00.000Z',
    });
    expect(dayBoundsVn()).toEqual({});
  });
});

describe('listAudit', () => {
  it('passes filters and redacts rows', async () => {
    let seen: Record<string, unknown> = {};
    const rpc: Rpc = async (_fn, args) => {
      seen = args;
      return {
        ok: true,
        nextCursor: 40,
        items: [
          {
            id: 41,
            createdAt: 't',
            actor: 'operator',
            actorId: UID,
            action: 'media_approved',
            reason: 'gọi 0912345678',
            data: { mediaId: 'm', phone: '+84912345678' },
          },
        ],
      };
    };
    const { deps } = fakeDeps({ rpc });
    const r = await listAudit(
      { deps, operator },
      { action: 'media_approved', actorId: UID, from: '2026-12-01', to: '2026-12-02', cursor: 100 },
    );
    expect(seen).toMatchObject({
      p_actor: UID,
      p_cursor: 100,
      p_limit: 50,
      p_filters: { action: 'media_approved', actorId: UID },
    });
    expect(r.ok && JSON.stringify(r.data)).not.toMatch(/0912|\+84/);
    expect(r.ok && r.data.nextCursor).toBe(40);
  });
});

describe('catalog', () => {
  it('maps each kind to its RPC with p_actor and p_reason', async () => {
    const calls: [string, Record<string, unknown>][] = [];
    const rpc: Rpc = async (fn, args) => {
      calls.push([fn, args]);
      return { ok: true, id: 7 };
    };
    const { deps } = fakeDeps({ rpc });
    const base = {
      id: null,
      slug: 'a-b',
      name: 'A B',
      sortOrder: 1,
      active: true,
      reason: 'thêm mục mới',
    };
    await upsertCatalog({ deps, operator }, { kind: 'categories', iconKey: null, ...base });
    await upsertCatalog({ deps, operator }, { kind: 'styles', ...base });
    await upsertCatalog(
      { deps, operator },
      { kind: 'regions', code: 'NQ202-99', adminUnitVersion: '2025', ...base },
    );
    expect(calls.map(([f]) => f)).toEqual([
      'admin_upsert_category',
      'admin_upsert_style_tag',
      'admin_upsert_region',
    ]);
    for (const [, a] of calls) expect(a).toMatchObject({ p_actor: UID, p_reason: 'thêm mục mới' });
    expect(calls[2]?.[1]).toMatchObject({ p_code: 'NQ202-99', p_admin_unit_version: '2025' });
  });

  it('surfaces ALREADY_EXISTS and list parse', async () => {
    const { deps } = fakeDeps({ rpc: async () => ({ ok: false, error: 'ALREADY_EXISTS' }) });
    expect(
      await upsertCatalog(
        { deps, operator },
        {
          kind: 'styles',
          id: null,
          slug: 'x',
          name: 'X',
          sortOrder: 0,
          active: true,
          reason: 'thêm mục mới',
        },
      ),
    ).toEqual({ ok: false, code: 'ALREADY_EXISTS' });
    const ok = fakeDeps({
      rpc: async () => ({
        ok: true,
        items: [{ id: 1, slug: 'a', name: 'A', sortOrder: 1, active: true, usage: 2 }],
      }),
    });
    expect((await listCatalog({ deps: ok.deps, operator }, 'styles')).ok).toBe(true);
  });

  it('POST /api/ops/catalog validates: reason required, slug format, unknown kind', async () => {
    const { deps, rpc } = fakeDeps({
      role: 'admin',
      rpc: async (fn) => (fn === 'admin_get_operator_role' ? 'admin' : { ok: true, id: 1 }),
    });
    const route = createOpsRoute(async () => deps).route(catalogUpsertHandler);
    const post = (body: unknown) => route(req('POST', '/api/ops/catalog', { body }));
    const good = {
      kind: 'styles',
      id: null,
      slug: 'tone-am',
      name: 'Tông ấm',
      sortOrder: 1,
      active: true,
      reason: 'thêm phong cách',
    };
    expect((await post({ ...good, reason: 'x' })).status).toBe(400);
    expect((await post({ ...good, slug: 'Bad Slug' })).status).toBe(400);
    expect((await post({ ...good, kind: 'nope' })).status).toBe(400);
    expect((await post({ ...good, extra: 1 })).status).toBe(400);
    expect((await post(good)).status).toBe(200);
    expect(rpc).toHaveBeenCalledWith(
      'admin_upsert_style_tag',
      expect.objectContaining({ p_actor: UID }),
    );
  });
});

describe('GET /api/ops/audit', () => {
  it('validates filters (bad uuid / action / date → 400) and returns rows', async () => {
    const { deps } = fakeDeps({
      rpc: async (fn) => (fn === 'admin_get_operator_role' ? 'admin' : { ok: true, items: [] }),
    });
    const route = createOpsRoute(async () => deps).route(auditListHandler);
    const get = (qs: string) => route(req('GET', `/api/ops/audit${qs}`));
    expect((await get('?actorId=nope')).status).toBe(400);
    expect((await get('?action=DROP TABLE')).status).toBe(400);
    expect((await get('?from=yesterday')).status).toBe(400);
    expect((await get(`?action=media_approved&actorId=${UID}&from=2026-12-01`)).status).toBe(200);
  });
});
