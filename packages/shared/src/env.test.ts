import { describe, expect, it } from 'vitest';
import {
  EnvError,
  parseMobileConfig,
  parseMobileEnv,
  parseMobileSentryEnv,
  parseWebClientEnv,
  parseWebOpsEnv,
  parseWebPublicEnv,
  parseWebSentryEnv,
  parseWebServerEnv,
} from './env';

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

describe('sentry / mobile config / web client env', () => {
  it('sentry is disabled and traces 0 when nothing is set', () => {
    expect(parseMobileSentryEnv({})).toEqual({
      dsn: undefined,
      environment: 'development',
      tracesSampleRate: 0,
    });
    expect(parseWebSentryEnv({ NEXT_PUBLIC_SENTRY_DSN: '' }).dsn).toBeUndefined();
  });

  it('parses sentry dsn and rate, rejects bad values by name only', () => {
    const ok = parseWebSentryEnv({
      NEXT_PUBLIC_SENTRY_DSN: 'https://abc@o1.ingest.sentry.io/2',
      NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE: '0.05',
    });
    expect(ok.tracesSampleRate).toBe(0.05);
    try {
      parseMobileSentryEnv({ EXPO_PUBLIC_SENTRY_DSN: 'secret-not-a-url' });
      expect.fail('should throw');
    } catch (e) {
      expect((e as EnvError).missing).toEqual(['dsn']);
      expect((e as EnvError).message).not.toContain('secret-not-a-url');
    }
    expect(() => parseMobileSentryEnv({ EXPO_PUBLIC_SENTRY_TRACES_SAMPLE_RATE: '2' })).toThrow(
      EnvError,
    );
  });

  it('mobile mock mode needs no variables (default)', () => {
    expect(parseMobileConfig({})).toMatchObject({ dataSource: 'mock', googleAuthEnabled: false });
    expect(parseMobileConfig({ EXPO_PUBLIC_DATA_SOURCE: 'weird' }).dataSource).toBe('mock');
  });

  it('mobile supabase mode lists every missing variable', () => {
    try {
      parseMobileConfig({ EXPO_PUBLIC_DATA_SOURCE: 'supabase', EXPO_PUBLIC_GOOGLE_AUTH: 'on' });
      expect.fail('should throw');
    } catch (e) {
      expect((e as EnvError).missing).toEqual(['supabaseUrl', 'supabaseAnonKey', 'appUrl']);
    }
    const cfg = parseMobileConfig({
      EXPO_PUBLIC_DATA_SOURCE: 'supabase',
      EXPO_PUBLIC_SUPABASE_URL: 'https://x.supabase.co',
      EXPO_PUBLIC_SUPABASE_ANON_KEY: anon,
      EXPO_PUBLIC_APP_URL: 'https://shotbook.app',
    });
    expect(cfg.dataSource).toBe('supabase');
  });

  it('web client env: turnstile site key optional, blank = unset', () => {
    expect(parseWebClientEnv({}).turnstileSiteKey).toBeUndefined();
    expect(
      parseWebClientEnv({ NEXT_PUBLIC_TURNSTILE_SITE_KEY: '' }).turnstileSiteKey,
    ).toBeUndefined();
    expect(parseWebClientEnv({ NEXT_PUBLIC_TURNSTILE_SITE_KEY: '1x00AA' }).turnstileSiteKey).toBe(
      '1x00AA',
    );
  });
});

describe('ops env (ADR-024)', () => {
  it('treats blank or missing OPS_HOST as disabled', () => {
    expect(parseWebOpsEnv({}).opsHost).toBeUndefined();
    expect(parseWebOpsEnv({ OPS_HOST: '  ' }).opsHost).toBeUndefined();
  });

  it('accepts a bare host (lowercased, optional port) and rejects URLs or paths', () => {
    expect(parseWebOpsEnv({ OPS_HOST: 'Ops.Example.com' }).opsHost).toBe('ops.example.com');
    expect(parseWebOpsEnv({ OPS_HOST: 'ops.localhost:3000' }).opsHost).toBe('ops.localhost:3000');
    for (const bad of ['https://ops.example.com', 'ops.example.com/x', 'ops example', '-ops.com']) {
      expect(() => parseWebOpsEnv({ OPS_HOST: bad })).toThrow(EnvError);
    }
  });
});
