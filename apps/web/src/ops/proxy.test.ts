import { NextRequest } from 'next/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { proxy } from '../../proxy';

const call = (host: string, path: string) =>
  proxy(new NextRequest(`https://${host}${path}`, { headers: { host } }));

afterEach(() => vi.unstubAllEnvs());

describe('proxy host gating (ADR-024)', () => {
  it('OPS_HOST unset: ops is disabled (404 on every host), main site unchanged', async () => {
    vi.stubEnv('OPS_HOST', '');
    expect((await call('example.com', '/ops')).status).toBe(404);
    expect((await call('example.com', '/api/ops/media/queue')).status).toBe(404);
    expect((await call('ops.example.com', '/ops')).status).toBe(404);
    const home = await call('example.com', '/dieu-khoan');
    expect(home.status).toBe(200);
    expect(home.headers.get('x-robots-tag')).toBeNull();
    expect(home.headers.get('content-security-policy')).toContain(
      'https://challenges.cloudflare.com',
    );
  });

  it('main host never serves ops paths; ops host serves only ops paths', async () => {
    vi.stubEnv('OPS_HOST', 'ops.example.com');
    expect((await call('example.com', '/ops/media')).status).toBe(404);
    expect((await call('example.com', '/api/ops/audit')).status).toBe(404);
    expect((await call('ops.example.com', '/api/public/slots')).status).toBe(404);
    expect((await call('ops.example.com', '/nguyen-an')).status).toBe(404);
    expect((await call('ops.example.com', '/b/abc')).status).toBe(404);
    const root = await call('ops.example.com', '/');
    expect(root.status).toBe(307);
    expect(root.headers.get('location')).toBe('https://ops.example.com/ops');
  });

  it('ops responses are noindex, no-store, no-referrer with the strict ops CSP', async () => {
    vi.stubEnv('OPS_HOST', 'ops.example.com');
    vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', 'https://key@o1.ingest.sentry.io/2');
    vi.stubEnv('SUPABASE_URL', 'https://abc.supabase.co');
    for (const path of ['/ops/media', '/api/ops/media/queue']) {
      const res = await call('ops.example.com', path);
      expect(res.status).toBe(200);
      expect(res.headers.get('x-robots-tag')).toBe('noindex, nofollow');
      expect(res.headers.get('cache-control')).toBe('no-store');
      expect(res.headers.get('referrer-policy')).toBe('no-referrer');
      const csp = res.headers.get('content-security-policy') ?? '';
      expect(csp).toContain("connect-src 'self';");
      expect(csp).not.toContain('sentry');
      expect(csp).not.toContain('challenges.cloudflare.com');
      expect(csp).toContain("frame-src 'none'");
      expect(csp).toContain("img-src 'self' data: https://abc.supabase.co;");
      expect(csp).toMatch(/script-src 'self' 'nonce-[^']+' 'strict-dynamic';/);
    }
  });

  it('the 404 on the ops host is also noindex', async () => {
    vi.stubEnv('OPS_HOST', 'ops.example.com');
    expect((await call('ops.example.com', '/zzz')).headers.get('x-robots-tag')).toBe(
      'noindex, nofollow',
    );
  });
});
