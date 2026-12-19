import { withSentryConfig } from '@sentry/nextjs/config';
import type { NextConfig } from 'next';
import { resolveSentryRelease } from './src/lib/sentry-release';

const sentryRelease = resolveSentryRelease(process.env);

// CSP được đặt theo từng request trong proxy.ts (cần nonce). Các header tĩnh còn lại ở đây.
const securityHeaders = [
  { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
];

const config: NextConfig = {
  transpilePackages: ['@shotbook/shared'],
  poweredByHeader: false,
  // Release Sentry (NFR-OBS-02) tính lúc build, nhúng vào cả bundle client lẫn server.
  ...(sentryRelease ? { env: { NEXT_PUBLIC_SENTRY_RELEASE: sentryRelease } } : {}),
  // Ẩn nút chỉ báo dev (đè lên thanh giá nổi ở đáy trang khách khi demo).
  devIndicators: false,
  async headers() {
    // Thứ tự quan trọng: rule sau ghi đè header trùng tên của rule trước.
    // /b/* phải đứng SAU để Referrer-Policy: no-referrer có hiệu lực (chống lộ token — T4).
    return [
      { source: '/:path*', headers: securityHeaders },
      {
        source: '/b/:path*',
        headers: [
          { key: 'Referrer-Policy', value: 'no-referrer' },
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
          { key: 'Cache-Control', value: 'no-store' },
        ],
      },
    ];
  },
};

// Tải source map lên Sentry chỉ khi có SENTRY_AUTH_TOKEN (CI/Cloudflare build). Không có → build như cũ,
// không đụng tới Sentry và không cần tài khoản (dev, test, CI mặc định).
const sentryAuthToken = process.env.SENTRY_AUTH_TOKEN;

export default sentryAuthToken
  ? withSentryConfig(config, {
      ...(process.env.SENTRY_ORG ? { org: process.env.SENTRY_ORG } : {}),
      ...(process.env.SENTRY_PROJECT ? { project: process.env.SENTRY_PROJECT } : {}),
      ...(sentryRelease ? { release: { name: sentryRelease } } : {}),
      authToken: sentryAuthToken,
      silent: true,
      telemetry: false,
      // Chỉ upload map của file ứng dụng; xoá map khỏi bản build sau khi upload để không lộ mã nguồn.
      sourcemaps: { deleteSourcemapsAfterUpload: true },
    })
  : config;
