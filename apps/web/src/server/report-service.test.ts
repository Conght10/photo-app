import { describe, expect, it, vi } from 'vitest';
import type { Rpc } from './postgrest';
import type { PublicDeps } from './public-service';
import { reportProfile } from './report-service';

const valid = {
  slug: 'nguyen-an',
  reason: 'scam',
  detail: ' Thu cọc rồi chặn ',
  turnstileToken: 't',
};

function makeDeps(
  rpcResult: unknown = { ok: true },
  opts: { captcha?: boolean; limited?: boolean } = {},
) {
  const rpc = vi.fn<Rpc>(async () => rpcResult);
  const limit = vi.fn(async () => !opts.limited);
  const verifyCaptcha = vi.fn(async () => opts.captcha ?? true);
  const deps: PublicDeps = {
    rpc,
    storagePublicUrl: 'https://example.supabase.co/storage/v1/object/public',
    verifyCaptcha,
    limit,
    now: () => new Date(),
  };
  return { deps, rpc, limit, verifyCaptcha };
}

describe('reportProfile (POST /api/public/reports)', () => {
  it('rejects bad, missing or oversized input with VALIDATION before any I/O', async () => {
    const { deps, rpc, verifyCaptcha } = makeDeps();
    for (const body of [
      undefined,
      {},
      { ...valid, reason: 'spam' },
      { ...valid, slug: 'A!' },
      { ...valid, detail: 'x'.repeat(1001) },
      { ...valid, contact: 'x'.repeat(101) },
      { ...valid, turnstileToken: '' },
    ])
      expect(await reportProfile(deps, body, '1.1.1.1')).toEqual({ ok: false, code: 'VALIDATION' });
    expect(verifyCaptcha).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });

  it('fails CAPTCHA (403) before rate limit and DB', async () => {
    const { deps, rpc, limit } = makeDeps({ ok: true }, { captcha: false });
    expect(await reportProfile(deps, valid, '1.1.1.1')).toEqual({ ok: false, code: 'CAPTCHA' });
    expect(limit).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });

  it('returns RATE_LIMITED (429) using the reportIp limiter keyed by IP', async () => {
    const { deps, rpc, limit } = makeDeps({ ok: true }, { limited: true });
    expect(await reportProfile(deps, valid, '1.1.1.1')).toEqual({
      ok: false,
      code: 'RATE_LIMITED',
    });
    expect(limit).toHaveBeenCalledWith('reportIp', '1.1.1.1');
    expect(rpc).not.toHaveBeenCalled();
  });

  it('stores the report through public_report_profile with trimmed values', async () => {
    const { deps, rpc } = makeDeps();
    const r = await reportProfile(deps, valid, '1.1.1.1');
    expect(r).toEqual({ ok: true, data: { received: true }, status: 201 });
    expect(rpc).toHaveBeenCalledWith('public_report_profile', {
      p_slug: 'nguyen-an',
      p_reason: 'scam',
      p_detail: 'Thu cọc rồi chặn',
      p_contact: null,
    });
  });

  it('maps RPC failures to stable codes', async () => {
    expect(
      await reportProfile(makeDeps({ ok: false, error: 'VALIDATION' }).deps, valid, 'ip'),
    ).toEqual({
      ok: false,
      code: 'VALIDATION',
    });
    expect(await reportProfile(makeDeps({ weird: 1 }).deps, valid, 'ip')).toEqual({
      ok: false,
      code: 'INTERNAL',
    });
  });
});
