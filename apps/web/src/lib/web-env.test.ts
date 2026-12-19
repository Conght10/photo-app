import { afterEach, describe, expect, it, vi } from 'vitest';
import { turnstileProps, webClientEnv } from './web-env';

afterEach(() => vi.unstubAllEnvs());

describe('webClientEnv', () => {
  it('reads the Turnstile site key through parseWebClientEnv', () => {
    vi.stubEnv('NEXT_PUBLIC_TURNSTILE_SITE_KEY', '1x00AA');
    expect(webClientEnv().turnstileSiteKey).toBe('1x00AA');
    expect(turnstileProps('n')).toEqual({ siteKey: '1x00AA', nonce: 'n' });
  });

  it('gives an empty site key when unset', () => {
    vi.stubEnv('NEXT_PUBLIC_TURNSTILE_SITE_KEY', '');
    expect(turnstileProps('n')).toEqual({ siteKey: '', nonce: 'n' });
  });
});
