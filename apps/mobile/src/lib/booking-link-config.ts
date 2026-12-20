// Không import gì: được app.config.ts nạp lúc build (không qua alias/bundler).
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
