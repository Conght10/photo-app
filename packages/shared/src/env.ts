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

function parse<T extends z.ZodTypeAny>(schema: T, input: Record<string, unknown>): z.infer<T> {
  const result = schema.safeParse(input);
  if (!result.success) {
    // chỉ báo TÊN biến lỗi, không in giá trị (tránh lộ khoá vào log)
    throw new EnvError([...new Set(result.error.issues.map((i) => i.path.join('.')))]);
  }
  return result.data;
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

export function parseMobileEnv(source: Record<string, string | undefined>): PublicEnv {
  return parse(publicEnvSchema, {
    supabaseUrl: source['EXPO_PUBLIC_SUPABASE_URL'],
    supabaseAnonKey: source['EXPO_PUBLIC_SUPABASE_ANON_KEY'],
    appUrl: source['EXPO_PUBLIC_APP_URL'],
  });
}
