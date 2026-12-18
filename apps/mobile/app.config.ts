import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * Mở rộng app.json bằng giá trị phụ thuộc môi trường lúc build (EAS). Không có biến nào → cấu hình
 * y hệt app.json (expo start, jest, preview mock không đổi).
 *
 * - GOOGLE_SERVICES_JSON: đường dẫn file google-services.json (EAS file secret/env kiểu file). Không commit
 *   file này (docs/16 §5.3). Cần cho FCM trên bản Android thật; để trống khi build mock.
 * - SENTRY_AUTH_TOKEN (+ SENTRY_ORG, SENTRY_PROJECT): bật config plugin của Sentry để tải source map lúc build.
 *   Không có token → không thêm plugin. DSN nằm ở EXPO_PUBLIC_SENTRY_DSN (đọc lúc chạy, xem src/lib/sentry.ts).
 */
export default ({ config }: ConfigContext): ExpoConfig => {
  const googleServicesFile = process.env.GOOGLE_SERVICES_JSON;
  const sentryToken = process.env.SENTRY_AUTH_TOKEN;
  const plugins = [...(config.plugins ?? [])];
  if (sentryToken) {
    plugins.push([
      '@sentry/react-native/expo',
      {
        organization: process.env.SENTRY_ORG,
        project: process.env.SENTRY_PROJECT,
      },
    ]);
  }
  return {
    ...config,
    name: config.name ?? 'Shotbook',
    slug: config.slug ?? 'shotbook',
    android: {
      ...config.android,
      ...(googleServicesFile ? { googleServicesFile } : {}),
    },
    plugins,
  };
};
