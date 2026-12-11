import { describe, expect, it, vi } from 'vitest';
import { clientIp } from './client-ip';
import { MAX_BODY_BYTES, readJsonBody, toResponse } from './http';
import { createRpc, RpcError } from './postgrest';
import { rateLimitKey } from './rate-limit';
import { createTurnstileVerifier } from './turnstile';

describe('rateLimitKey', () => {
  it('is deterministic per subject and never contains the raw IP/phone', async () => {
    const a = await rateLimitKey(
      'secret-secret-secret-secret-1234',
      'bookingPhone',
      '+84912345678',
    );
    const b = await rateLimitKey(
      'secret-secret-secret-secret-1234',
      'bookingPhone',
      '+84912345678',
    );
    const c = await rateLimitKey(
      'secret-secret-secret-secret-1234',
      'bookingPhone',
      '+84912345679',
    );
    expect(a).toBe(b);
    expect(a).not.toBe(c);
    expect(a).toMatch(/^bookingPhone:[0-9a-f]{32}$/);
    expect(a).not.toContain('912345678');
  });
});

describe('createTurnstileVerifier', () => {
  const respond = (body: unknown, ok = true) =>
    vi.fn<typeof fetch>(async () => new Response(JSON.stringify(body), { status: ok ? 200 : 500 }));

  it('passes only when Cloudflare says success, and fails closed on errors', async () => {
    expect(await createTurnstileVerifier('s', respond({ success: true }))('t', '1.1.1.1')).toBe(
      true,
    );
    expect(await createTurnstileVerifier('s', respond({ success: false }))('t', '1.1.1.1')).toBe(
      false,
    );
    expect(await createTurnstileVerifier('s', respond({}, false))('t', '1.1.1.1')).toBe(false);
    const boom = vi.fn<typeof fetch>(async () => {
      throw new Error('offline');
    });
    expect(await createTurnstileVerifier('s', boom)('t', '1.1.1.1')).toBe(false);
  });
});

describe('clientIp', () => {
  it('prefers Cloudflare, then the first forwarded address', () => {
    expect(
      clientIp(new Headers({ 'cf-connecting-ip': '1.1.1.1', 'x-forwarded-for': '2.2.2.2' })),
    ).toBe('1.1.1.1');
    expect(clientIp(new Headers({ 'x-forwarded-for': '3.3.3.3, 10.0.0.1' }))).toBe('3.3.3.3');
    expect(clientIp(new Headers())).toBe('unknown');
  });
});

describe('http helpers', () => {
  it('maps error codes to HTTP status with no-store', async () => {
    const res = toResponse({ ok: false, code: 'RATE_LIMITED' });
    expect(res.status).toBe(429);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual({ error: { code: 'RATE_LIMITED' } });
  });

  it('refuses bodies over 10 KB and invalid JSON', async () => {
    const big = new Request('http://x', { method: 'POST', body: 'x'.repeat(MAX_BODY_BYTES + 1) });
    expect(await readJsonBody(big)).toBeUndefined();
    expect(
      await readJsonBody(new Request('http://x', { method: 'POST', body: '{' })),
    ).toBeUndefined();
    expect(
      await readJsonBody(new Request('http://x', { method: 'POST', body: '{"a":1}' })),
    ).toEqual({
      a: 1,
    });
  });
});

describe('createRpc', () => {
  it('calls PostgREST with the service key and hides DB error bodies', async () => {
    const f = vi.fn<typeof fetch>(async () => new Response('{"ok":true}', { status: 200 }));
    await createRpc({ url: 'http://db/', serviceKey: 'k', fetch: f })('public_get_profile', {
      p_slug: 'a',
    });
    const [url, init] = f.mock.calls[0] ?? [];
    expect(url).toBe('http://db/rest/v1/rpc/public_get_profile');
    expect(new Headers(init?.headers).get('authorization')).toBe('Bearer k');

    const failing = vi.fn<typeof fetch>(async () => new Response('secret detail', { status: 500 }));
    await expect(
      createRpc({ url: 'http://db', serviceKey: 'k', fetch: failing })('x', {}),
    ).rejects.toBeInstanceOf(RpcError);
  });
});
