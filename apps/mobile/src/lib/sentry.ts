import { parseMobileSentryEnv, scrubEvent } from '@shotbook/shared';

/**
 * Sentry cho app (docs/02: lỗi mobile → Sentry). DSN (EXPO_PUBLIC_SENTRY_DSN) trống → không nạp SDK,
 * không gọi mạng (dev, jest, CI). Không replay, không tracing mặc định, không PII; mọi event/breadcrumb
 * đi qua `scrubEvent` (xoá SĐT, số tài khoản, email, token /b/<token>, header, body, query).
 * Expo chỉ nhúng EXPO_PUBLIC_* khi viết tường minh `process.env.EXPO_PUBLIC_X`.
 * Trả về true nếu đã khởi tạo.
 */
export async function initSentry(): Promise<boolean> {
  const env = parseMobileSentryEnv({
    EXPO_PUBLIC_SENTRY_DSN: process.env.EXPO_PUBLIC_SENTRY_DSN,
    EXPO_PUBLIC_SENTRY_ENVIRONMENT: process.env.EXPO_PUBLIC_SENTRY_ENVIRONMENT,
    EXPO_PUBLIC_SENTRY_TRACES_SAMPLE_RATE: process.env.EXPO_PUBLIC_SENTRY_TRACES_SAMPLE_RATE,
  });
  if (!env.dsn) return false;
  // Nạp muộn để jest/chế độ mock không phải tải module native của Sentry.
  const Sentry = await import('@sentry/react-native');
  Sentry.init({
    dsn: env.dsn,
    environment: env.environment,
    sendDefaultPii: false,
    tracesSampleRate: env.tracesSampleRate,
    beforeSend: (event) => scrubEvent(event),
    beforeBreadcrumb: (crumb) => scrubEvent(crumb),
  });
  return true;
}
