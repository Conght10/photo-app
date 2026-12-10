import type { NextConfig } from 'next';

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

export default config;
