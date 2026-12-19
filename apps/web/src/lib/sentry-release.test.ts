import { describe, expect, it } from 'vitest';
import { resolveSentryRelease } from './sentry-release';

describe('resolveSentryRelease', () => {
  it('prefers SENTRY_RELEASE over host commit SHA', () => {
    expect(
      resolveSentryRelease({ SENTRY_RELEASE: 'web@1.2.3', CF_PAGES_COMMIT_SHA: 'abc' }),
    ).toBe('web@1.2.3');
  });

  it('falls back to the host commit SHA', () => {
    expect(resolveSentryRelease({ SENTRY_RELEASE: ' ', CF_PAGES_COMMIT_SHA: 'abc123' })).toBe(
      'abc123',
    );
    expect(resolveSentryRelease({ VERCEL_GIT_COMMIT_SHA: 'def456' })).toBe('def456');
  });

  it('is undefined when nothing is set', () => {
    expect(resolveSentryRelease({})).toBeUndefined();
  });
});
