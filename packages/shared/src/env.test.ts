import { describe, expect, it } from 'vitest';
import { EnvError, parseMobileEnv, parseWebPublicEnv, parseWebServerEnv } from './env';

const anon = 'anon-key-'.padEnd(40, 'x');
const service = 'service-role-key-'.padEnd(40, 'y');

const web = {
  NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321',
  NEXT_PUBLIC_SUPABASE_ANON_KEY: anon,
  NEXT_PUBLIC_APP_URL: 'http://localhost:3000',
};

describe('env parsing', () => {
  it('parses public web env', () => {
    expect(parseWebPublicEnv(web)).toEqual({
      supabaseUrl: 'http://127.0.0.1:54321',
      supabaseAnonKey: anon,
      appUrl: 'http://localhost:3000',
    });
  });

  it('parses server env and falls back to public Supabase URL', () => {
    const env = parseWebServerEnv({
      ...web,
      SUPABASE_SERVICE_ROLE_KEY: service,
      TURNSTILE_SECRET_KEY: '1x0000000000000000000000000000000AA',
      RATE_LIMIT_HMAC_KEY: 'k'.repeat(32),
    });
    expect(env.supabaseServiceRoleKey).toBe(service);
    expect(env.supabaseUrl).toBe(web.NEXT_PUBLIC_SUPABASE_URL);
  });

  it('reports missing variable names without leaking values', () => {
    try {
      parseWebServerEnv({ ...web, SUPABASE_SERVICE_ROLE_KEY: 'short' });
      expect.fail('should throw');
    } catch (e) {
      expect(e).toBeInstanceOf(EnvError);
      const err = e as EnvError;
      expect(err.missing).toEqual(
        expect.arrayContaining([
          'supabaseServiceRoleKey',
          'turnstileSecretKey',
          'rateLimitHmacKey',
        ]),
      );
      expect(err.message).not.toContain('short');
    }
  });

  it('parses mobile env', () => {
    expect(() =>
      parseMobileEnv({
        EXPO_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321',
        EXPO_PUBLIC_SUPABASE_ANON_KEY: anon,
        EXPO_PUBLIC_APP_URL: 'not a url',
      }),
    ).toThrow(EnvError);
  });
});
