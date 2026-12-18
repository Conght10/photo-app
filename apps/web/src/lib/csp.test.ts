import { describe, expect, it } from 'vitest';
import { buildCsp, supabaseStorageOrigin } from '../../proxy';

describe('buildCsp connect-src', () => {
  it('stays self-only without Sentry DSN', () => {
    expect(buildCsp('n', false)).toContain("connect-src 'self';");
    expect(buildCsp('n', false, '')).toContain("connect-src 'self';");
  });

  it('adds only the Sentry ingest origin when DSN is set', () => {
    const csp = buildCsp('n', false, 'https://key@o1.ingest.sentry.io/2');
    expect(csp).toContain("connect-src 'self' https://o1.ingest.sentry.io;");
    expect(csp).not.toContain('key@');
    expect(csp).toContain("script-src 'self' 'nonce-n' 'strict-dynamic'");
  });
});

describe('buildCsp img-src', () => {
  it('allows only the configured Supabase storage origin', () => {
    const csp = buildCsp('n', false, undefined, 'https://abc.supabase.co');
    expect(csp).toContain("img-src 'self' data: https://abc.supabase.co;");
    expect(csp).not.toContain('*.supabase.co');
    expect(csp).not.toContain('https://other.supabase.co');
  });

  it('ignores malformed or insecure non-local Supabase URLs', () => {
    expect(supabaseStorageOrigin('not a url')).toBeNull();
    expect(supabaseStorageOrigin('http://storage.example.com')).toBeNull();
    expect(buildCsp('n', false, undefined, 'http://localhost:54321')).toContain(
      "img-src 'self' data: http://localhost:54321;",
    );
  });
});

describe('buildCsp ops (ADR-024)', () => {
  it('is stricter than the public CSP: no Turnstile, no frames, no Sentry, nonce kept', () => {
    const csp = buildCsp('n', false, 'https://key@o1.ingest.sentry.io/2', 'https://abc.supabase.co', true);
    expect(csp).toContain("script-src 'self' 'nonce-n' 'strict-dynamic';");
    expect(csp).toContain("frame-src 'none'");
    expect(csp).toContain("connect-src 'self';");
    expect(csp).toContain("img-src 'self' data: https://abc.supabase.co;");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).not.toContain('cloudflare');
    expect(csp).not.toContain('sentry');
  });

  it('leaves the public CSP unchanged by default', () => {
    expect(buildCsp('n', false)).toContain('frame-src https://challenges.cloudflare.com');
  });
});
