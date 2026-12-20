import type { ConfigContext, ExpoConfig } from 'expo/config';

// Đặt ngay trong file: Expo nạp app.config.ts mà không phân giải import .ts tương đối.
/**
 * Cấu hình link xác minh (App Links / Universal Links) cho `/b/*` từ `EXPO_PUBLIC_APP_URL` (domain thật).
 * Thiếu / không phải https → không thêm gì (build mock không đổi). Android còn cần `/.well-known/assetlinks.json`
 * và iOS `apple-app-site-association` ở domain (chờ staging); xem docs/16.
 */
export function bookingLinkConfig(appUrl: string | undefined): {
  host: string;
  intentFilters: {
    action: 'VIEW';
    autoVerify: true;
    data: { scheme: 'https'; host: string; pathPrefix: string }[];
    category: ('BROWSABLE' | 'DEFAULT')[];
  }[];
  associatedDomains: string[];
} | null {
  if (!appUrl) return null;
  let host: string;
  try {
    const u = new URL(appUrl);
    if (u.protocol !== 'https:') return null;
    host = u.host;
  } catch {
    return null;
  }
  return {
    host,
    intentFilters: [
      {
        action: 'VIEW',
        autoVerify: true,
        data: [{ scheme: 'https', host, pathPrefix: '/b/' }],
        category: ['BROWSABLE', 'DEFAULT'],
      },
    ],
    associatedDomains: [`applinks:${host}`],
  };
}

/**
 * Mở rộng app.json bằng giá trị phụ thuộc môi trường lúc build (EAS). Không có biến nào → cấu hình
 * y hệt app.json (expo start, jest, preview mock không đổi).
 *
 * - GOOGLE_SERVICES_JSON: đường dẫn file google-services.json (EAS file secret/env kiểu file). Không commit
 *   file này (docs/16 §5.3). Cần cho FCM trên bản Android thật; để trống khi build mock.
 * - EXPO_PUBLIC_APP_URL (https): bật App Links/Universal Links cho `/b/<token>` (intent filter Android + associatedDomains iOS).
 *   Chưa xác minh được tới khi domain host `assetlinks.json` / `apple-app-site-association` (chờ staging).
 * - SENTRY_AUTH_TOKEN (+ SENTRY_ORG, SENTRY_PROJECT): bật config plugin của Sentry để tải source map lúc build.
 *   Không có token → không thêm plugin. DSN nằm ở EXPO_PUBLIC_SENTRY_DSN (đọc lúc chạy, xem src/lib/sentry.ts).
 */
export default ({ config }: ConfigContext): ExpoConfig => {
  const googleServicesFile = process.env.GOOGLE_SERVICES_JSON;
  const sentryToken = process.env.SENTRY_AUTH_TOKEN;
  const link = bookingLinkConfig(process.env.EXPO_PUBLIC_APP_URL);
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
    ios: {
      ...config.ios,
      ...(link ? { associatedDomains: link.associatedDomains } : {}),
    },
    android: {
      ...config.android,
      ...(link ? { intentFilters: link.intentFilters } : {}),
      ...(googleServicesFile ? { googleServicesFile } : {}),
    },
    plugins,
  };
};
