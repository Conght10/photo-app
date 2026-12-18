import { parseWebSentryEnv, scrubEvent } from '@shotbook/shared';

/**
 * Cấu hình Sentry dùng chung cho client, server và edge (docs/02: lỗi web → Sentry gói free).
 * DSN trống → trả về null và KHÔNG khởi tạo SDK (dev, test, CI): không gọi mạng, không lỗi.
 * Không replay, không tracing mặc định (NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE=0), không PII mặc định.
 * Phải đọc từng biến NEXT_PUBLIC_* tường minh để Next nhúng đúng giá trị vào bundle.
 */
export interface WebSentryOptions {
  dsn: string;
  environment: string;
  tracesSampleRate: number;
  sendDefaultPii: false;
  beforeSend: <T>(event: T) => T;
  beforeBreadcrumb: <T>(crumb: T) => T;
}

export function webSentryOptions(): WebSentryOptions | null {
  const env = parseWebSentryEnv({
    NEXT_PUBLIC_SENTRY_DSN: process.env.NEXT_PUBLIC_SENTRY_DSN,
    NEXT_PUBLIC_SENTRY_ENVIRONMENT: process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT,
    NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE: process.env.NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE,
  });
  if (!env.dsn) return null;
  return {
    dsn: env.dsn,
    environment: env.environment,
    tracesSampleRate: env.tracesSampleRate,
    sendDefaultPii: false,
    beforeSend: scrubEvent,
    beforeBreadcrumb: scrubEvent,
  };
}

/** Origin của máy chủ nhận lỗi để cho vào CSP `connect-src`; null khi chưa cấu hình DSN. */
export function sentryConnectOrigin(dsn: string | undefined): string | null {
  if (!dsn) return null;
  try {
    return new URL(dsn).origin;
  } catch {
    return null;
  }
}
