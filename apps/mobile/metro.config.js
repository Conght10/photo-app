// Expo SDK 52+ tự nhận diện monorepo pnpm; không cần watchFolders/nodeModulesPaths thủ công.
const { getDefaultConfig } = require('expo/metro-config');

// Có SENTRY_AUTH_TOKEN (build upload source map) → dùng cấu hình Metro của Sentry để gắn Debug ID.
// Không có → cấu hình mặc định, không cần tài khoản Sentry.
if (process.env.SENTRY_AUTH_TOKEN) {
  const { getSentryExpoConfig } = require('@sentry/react-native/metro');
  module.exports = getSentryExpoConfig(__dirname);
} else {
  module.exports = getDefaultConfig(__dirname);
}
