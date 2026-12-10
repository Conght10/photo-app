module.exports = {
  preset: 'jest-expo',
  // Lần chạy đầu phải transform cả react-native (chậm trên Windows).
  testTimeout: 30000,
  testMatch: ['<rootDir>/src/**/*.test.ts?(x)'],
  moduleNameMapper: { '^@/(.*)$': '<rootDir>/src/$1' },
};
