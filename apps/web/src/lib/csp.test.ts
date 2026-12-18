import { describe, expect, it } from 'vitest';
import { buildCsp } from '../../proxy';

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
