import { afterEach, describe, expect, it, vi } from 'vitest';
import { sentryConnectOrigin, webSentryOptions } from './sentry-options';

afterEach(() => vi.unstubAllEnvs());

describe('webSentryOptions', () => {
  it('is null (Sentry disabled) without DSN', () => {
    vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', '');
    expect(webSentryOptions()).toBeNull();
  });

  it('builds privacy-safe options when DSN is set', () => {
    vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', 'https://k@o1.ingest.sentry.io/2');
    const o = webSentryOptions();
    expect(o?.sendDefaultPii).toBe(false);
    expect(o?.tracesSampleRate).toBe(0);
    expect(o?.beforeSend({ message: 'call 0912345678' })).toEqual({ message: 'call [phone]' });
  });
  it('includes the build-time release only when set', () => {
    vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', 'https://k@o1.ingest.sentry.io/2');
    vi.stubEnv('NEXT_PUBLIC_SENTRY_RELEASE', '');
    expect(webSentryOptions()).not.toHaveProperty('release');
    vi.stubEnv('NEXT_PUBLIC_SENTRY_RELEASE', 'abc123');
    expect(webSentryOptions()?.release).toBe('abc123');
  });
});

describe('sentryConnectOrigin', () => {
  it('returns the ingest origin only', () => {
    expect(sentryConnectOrigin('https://k@o1.ingest.sentry.io/2')).toBe(
      'https://o1.ingest.sentry.io',
    );
    expect(sentryConnectOrigin(undefined)).toBeNull();
    expect(sentryConnectOrigin('')).toBeNull();
    expect(sentryConnectOrigin('nonsense')).toBeNull();
  });
});
