import { describe, expect, it } from 'vitest';
import { authorizeOperator, sameOriginOk } from './guard';
import { OPS_HOST, UID, fakeDeps, req } from './test-helpers';

describe('authorizeOperator (ADR-024: một chỗ kiểm quyền)', () => {
  it('404 when the host is not the ops host or ops is disabled', async () => {
    const a = await authorizeOperator(fakeDeps().deps, { host: 'example.com' });
    expect(a).toMatchObject({ ok: false, status: 404 });
    const b = await authorizeOperator(fakeDeps({ opsHost: undefined }).deps, { host: OPS_HOST });
    expect(b).toMatchObject({ ok: false, status: 404 });
  });

  it('401 without a session, before touching the DB', async () => {
    const { deps, rpc } = fakeDeps({ session: null });
    expect(await authorizeOperator(deps, { host: OPS_HOST })).toEqual({
      ok: false,
      status: 401,
      code: 'UNAUTHENTICATED',
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it('401 MFA_REQUIRED on aal1 (and does not reveal operator status)', async () => {
    const { deps, rpc } = fakeDeps({ session: { uid: UID, aal: 'aal1' } });
    expect(await authorizeOperator(deps, { host: OPS_HOST })).toEqual({
      ok: false,
      status: 401,
      code: 'MFA_REQUIRED',
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it('aal1 is accepted only when the caller opts in (MFA enrolment), still requiring an operator', async () => {
    const ok = fakeDeps({ session: { uid: UID, aal: 'aal1' }, role: 'moderator' });
    expect(await authorizeOperator(ok.deps, { host: OPS_HOST, minAal: 'aal1' })).toMatchObject({
      ok: true,
    });
    const no = fakeDeps({ session: { uid: UID, aal: 'aal1' }, role: null });
    expect(await authorizeOperator(no.deps, { host: OPS_HOST, minAal: 'aal1' })).toMatchObject({
      status: 403,
    });
  });

  it('403 for a user who is not an active operator', async () => {
    const { deps, rpc } = fakeDeps({ role: null });
    expect(await authorizeOperator(deps, { host: OPS_HOST })).toEqual({
      ok: false,
      status: 403,
      code: 'NOT_OPERATOR',
    });
    expect(rpc).toHaveBeenCalledWith('admin_get_operator_role', { p_user_id: UID });
  });

  it('403 for a moderator on admin-only actions; admin passes everything', async () => {
    const mod = fakeDeps({ role: 'moderator' });
    expect(await authorizeOperator(mod.deps, { host: OPS_HOST, minRole: 'admin' })).toEqual({
      ok: false,
      status: 403,
      code: 'ROLE_FORBIDDEN',
    });
    expect(
      await authorizeOperator(mod.deps, { host: OPS_HOST, minRole: 'moderator' }),
    ).toMatchObject({ ok: true });
    const admin = fakeDeps({ role: 'admin' });
    expect(await authorizeOperator(admin.deps, { host: OPS_HOST, minRole: 'admin' })).toEqual({
      ok: true,
      operator: { uid: UID, role: 'admin' },
    });
  });
});

describe('sameOriginOk', () => {
  it('allows reads, and writes only with a matching Origin', () => {
    expect(sameOriginOk(req('GET', '/api/ops/audit', { origin: null }))).toBe(true);
    expect(sameOriginOk(req('POST', '/api/ops/x'))).toBe(true);
    expect(sameOriginOk(req('POST', '/api/ops/x', { origin: null }))).toBe(false);
    expect(sameOriginOk(req('POST', '/api/ops/x', { origin: 'https://evil.example' }))).toBe(false);
    expect(sameOriginOk(req('POST', '/api/ops/x', { origin: 'not a url' }))).toBe(false);
  });
});
