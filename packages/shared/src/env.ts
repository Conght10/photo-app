import { z } from 'zod';

/**
 * Kiểm tra biến môi trường khi khởi động (docs/17-technology.md §4.5). Thiếu/sai → dừng sớm.
 * Hàm nhận object nguồn thay vì đọc process.env trực tiếp để dùng được ở Next.js, Expo và test.
 * KHÔNG BAO GIỜ đưa serverEnvSchema vào bundle client (web) hay app mobile.
 */

const url = z.string().url();

/** Biến được phép lộ ra client (NEXT_PUBLIC_* / EXPO_PUBLIC_*): anon key vốn công khai, an toàn nhờ RLS. */
export const publicEnvSchema = z.object({
  supabaseUrl: url,
  supabaseAnonKey: z.string().min(20),
  appUrl: url,
});

export type PublicEnv = z.infer<typeof publicEnvSchema>;

export const serverEnvSchema = publicEnvSchema.extend({
  supabaseServiceRoleKey: z.string().min(20),
  turnstileSecretKey: z.string().min(1),
  /** Khoá HMAC để băm IP/SĐT trong rate_limits (docs/15 §2). */
  rateLimitHmacKey: z.string().min(32),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

export class EnvError extends Error {
  constructor(readonly missing: string[]) {
    super(`Invalid environment variables: ${missing.join(', ')}`);
    this.name = 'EnvError';
  }
}

/** Biến để trống trong .env (`KEY=`) coi như chưa đặt. */
function blankToUndefined(value: unknown): unknown {
  return typeof value === 'string' && value.trim() === '' ? undefined : value;
}

function parse<T extends z.ZodTypeAny>(schema: T, input: Record<string, unknown>): z.infer<T> {
  const result = schema.safeParse(input);
  if (!result.success) {
    // chỉ báo TÊN biến lỗi, không in giá trị (tránh lộ khoá vào log)
    throw new EnvError([...new Set(result.error.issues.map((i) => i.path.join('.')))]);
  }
  return result.data;
}

const optionalString = z.preprocess(blankToUndefined, z.string().min(1).optional());

/**
 * Sentry (docs/02): DSN trống = tắt hoàn toàn (dev, test, CI). Tracing mặc định 0 để nằm trong gói free.
 * DSN là địa chỉ công khai của dự án Sentry (không phải bí mật) nên được phép nằm trong NEXT_PUBLIC_* hoặc EXPO_PUBLIC_*.
 */
export const sentryEnvSchema = z.object({
  dsn: z.preprocess(blankToUndefined, z.string().url().optional()),
  environment: z.preprocess(blankToUndefined, z.string().min(1).default('development')),
  tracesSampleRate: z.preprocess(blankToUndefined, z.coerce.number().min(0).max(1).default(0)),
});

export type SentryEnv = z.infer<typeof sentryEnvSchema>;

export function parseWebSentryEnv(source: Record<string, string | undefined>): SentryEnv {
  return parse(sentryEnvSchema, {
    dsn: source['NEXT_PUBLIC_SENTRY_DSN'],
    environment: source['NEXT_PUBLIC_SENTRY_ENVIRONMENT'],
    tracesSampleRate: source['NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE'],
  });
}

export function parseMobileSentryEnv(source: Record<string, string | undefined>): SentryEnv {
  return parse(sentryEnvSchema, {
    dsn: source['EXPO_PUBLIC_SENTRY_DSN'],
    environment: source['EXPO_PUBLIC_SENTRY_ENVIRONMENT'],
    tracesSampleRate: source['EXPO_PUBLIC_SENTRY_TRACES_SAMPLE_RATE'],
  });
}

/** Cấu hình app thợ: `mock` (mặc định, không cần biến nào) hoặc `supabase` (bắt buộc đủ biến Supabase). */
export const mobileConfigSchema = z
  .object({
    dataSource: z.enum(['mock', 'supabase']),
    googleAuthEnabled: z.boolean(),
    supabaseUrl: z.preprocess(blankToUndefined, url.optional()),
    supabaseAnonKey: z.preprocess(blankToUndefined, z.string().min(20).optional()),
    appUrl: z.preprocess(blankToUndefined, url.optional()),
  })
  .superRefine((cfg, ctx) => {
    if (cfg.dataSource !== 'supabase') return;
    for (const key of ['supabaseUrl', 'supabaseAnonKey', 'appUrl'] as const) {
      if (cfg[key] === undefined) {
        ctx.addIssue({ code: 'custom', path: [key], message: 'required when dataSource=supabase' });
      }
    }
  });

export type MobileConfig = z.infer<typeof mobileConfigSchema>;

/** Giá trị lạ của EXPO_PUBLIC_DATA_SOURCE rơi về `mock` (giữ hành vi cũ). */
export function parseMobileConfig(source: Record<string, string | undefined>): MobileConfig {
  return parse(mobileConfigSchema, {
    dataSource: source['EXPO_PUBLIC_DATA_SOURCE'] === 'supabase' ? 'supabase' : 'mock',
    googleAuthEnabled: source['EXPO_PUBLIC_GOOGLE_AUTH'] === 'on',
    supabaseUrl: source['EXPO_PUBLIC_SUPABASE_URL'],
    supabaseAnonKey: source['EXPO_PUBLIC_SUPABASE_ANON_KEY'],
    appUrl: source['EXPO_PUBLIC_APP_URL'],
  });
}

/** Biến web phía công khai (bundle client): Turnstile site key. Thiếu → trang đặt lịch không có captcha. */
export const webClientEnvSchema = z.object({ turnstileSiteKey: optionalString });
export type WebClientEnv = z.infer<typeof webClientEnvSchema>;

export function parseWebClientEnv(source: Record<string, string | undefined>): WebClientEnv {
  return parse(webClientEnvSchema, { turnstileSiteKey: source['NEXT_PUBLIC_TURNSTILE_SITE_KEY'] });
}

export function parseWebPublicEnv(source: Record<string, string | undefined>): PublicEnv {
  return parse(publicEnvSchema, {
    supabaseUrl: source['NEXT_PUBLIC_SUPABASE_URL'],
    supabaseAnonKey: source['NEXT_PUBLIC_SUPABASE_ANON_KEY'],
    appUrl: source['NEXT_PUBLIC_APP_URL'],
  });
}

export function parseWebServerEnv(source: Record<string, string | undefined>): ServerEnv {
  return parse(serverEnvSchema, {
    supabaseUrl: source['SUPABASE_URL'] ?? source['NEXT_PUBLIC_SUPABASE_URL'],
    supabaseAnonKey: source['SUPABASE_ANON_KEY'] ?? source['NEXT_PUBLIC_SUPABASE_ANON_KEY'],
    appUrl: source['NEXT_PUBLIC_APP_URL'],
    supabaseServiceRoleKey: source['SUPABASE_SERVICE_ROLE_KEY'],
    turnstileSecretKey: source['TURNSTILE_SECRET_KEY'],
    rateLimitHmacKey: source['RATE_LIMIT_HMAC_KEY'],
  });
}

/**
 * Web vận hành (ADR-024): `OPS_HOST` là host tên miền phụ riêng (vd. `ops.example.com`, dev `ops.localhost:3000`), không scheme/đường dẫn.
 * Trống = tắt hẳn khu vận hành (mọi `/ops`, `/api/ops` trả 404). Chỉ server đọc.
 */
export const OPS_HOST_PATTERN = /^[a-z0-9]([a-z0-9.-]*[a-z0-9])?(:[0-9]{1,5})?$/;
export const opsEnvSchema = z.object({
  opsHost: z.preprocess(
    blankToUndefined,
    z.string().trim().toLowerCase().max(253).regex(OPS_HOST_PATTERN).optional(),
  ),
});
export type OpsEnv = z.infer<typeof opsEnvSchema>;

export function parseWebOpsEnv(source: Record<string, string | undefined>): OpsEnv {
  return parse(opsEnvSchema, { opsHost: source['OPS_HOST'] });
}

export function parseMobileEnv(source: Record<string, string | undefined>): PublicEnv {
  return parse(publicEnvSchema, {
    supabaseUrl: source['EXPO_PUBLIC_SUPABASE_URL'],
    supabaseAnonKey: source['EXPO_PUBLIC_SUPABASE_ANON_KEY'],
    appUrl: source['EXPO_PUBLIC_APP_URL'],
  });
}
