import { parseWebClientEnv, type WebClientEnv } from '@shotbook/shared';

/**
 * Điểm đọc duy nhất cho biến NEXT_PUBLIC_* của web. Phải truy cập tường minh `process.env.NEXT_PUBLIC_X`
 * để Next nhúng giá trị vào bundle client; mọi nơi khác gọi hàm này thay vì đọc thẳng.
 * Giá trị sai định dạng làm parse ném lỗi rõ ràng (build/render), không lặng lẽ chạy sai.
 */
export function rawWebPublicEnv(): Record<string, string | undefined> {
  return {
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY,
    NEXT_PUBLIC_SENTRY_DSN: process.env.NEXT_PUBLIC_SENTRY_DSN,
    NEXT_PUBLIC_SENTRY_ENVIRONMENT: process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT,
    NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE: process.env.NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE,
    NEXT_PUBLIC_SENTRY_RELEASE: process.env.NEXT_PUBLIC_SENTRY_RELEASE,
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
  };
}

export function webClientEnv(): WebClientEnv {
  return parseWebClientEnv(rawWebPublicEnv());
}

/** Props cho form có Turnstile; thiếu site key → chuỗi rỗng (không captcha, như hành vi cũ). */
export function turnstileProps(nonce: string): { siteKey: string; nonce: string } {
  return { siteKey: webClientEnv().turnstileSiteKey ?? '', nonce };
}

export function sentryDsn(): string | undefined {
  return rawWebPublicEnv()['NEXT_PUBLIC_SENTRY_DSN'] || undefined;
}
