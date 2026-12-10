module.exports = {
  preset: 'jest-expo',
  // Lần chạy đầu phải transform cả react-native (chậm trên Windows).
  testTimeout: 30000,
  testMatch: ['<rootDir>/src/**/*.test.ts?(x)'],
  // *.it.test.ts cần Supabase local + fetch thật → chạy riêng bằng jest.it.config.js (test:it)
  testPathIgnorePatterns: ['/node_modules/', '\\.it\\.test\\.ts$'],
  moduleNameMapper: { '^@/(.*)$': '<rootDir>/src/$1' },
};
