// Expo SDK 52+ tự nhận diện monorepo pnpm; không cần watchFolders/nodeModulesPaths thủ công.
const { getDefaultConfig } = require('expo/metro-config');

module.exports = getDefaultConfig(__dirname);
