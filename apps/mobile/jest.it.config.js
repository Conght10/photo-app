/**
 * Integration test với Supabase local (pnpm --filter @shotbook/mobile test:it).
 * Không dùng preset jest-expo: preset đó thay fetch toàn cục bằng bản giả.
 */
module.exports = {
  testEnvironment: 'node',
  testTimeout: 60000,
  testMatch: ['<rootDir>/src/**/*.it.test.ts'],
  moduleNameMapper: { '^@/(.*)$': '<rootDir>/src/$1' },
  // babel-preset-expo đổi process.env.EXPO_PUBLIC_* thành import 'expo/virtual/env' (ESM) → phải transform.
  transformIgnorePatterns: [
    '/node_modules/(?!(\\.pnpm/[^/]+/node_modules/)?(@shotbook|expo/virtual))',
  ],
};
