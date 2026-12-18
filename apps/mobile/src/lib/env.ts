import { parseMobileConfig, parseMobileEnv, type PublicEnv } from '@shotbook/shared';

/**
 * Cấu hình app thợ. Expo chỉ nhúng biến EXPO_PUBLIC_* khi viết đúng dạng `process.env.EXPO_PUBLIC_X`,
 * nên phải đọc từng biến tường minh (không truyền cả process.env).
 */

/** `mock` (mặc định): dữ liệu mẫu trong máy, không cần Supabase. `supabase`: dữ liệu thật. */
export type DataSource = 'mock' | 'supabase';

// Mock: không cần biến nào. Supabase: thiếu biến → EnvError liệt kê TÊN biến thiếu ngay khi khởi động.
const config = parseMobileConfig({
  EXPO_PUBLIC_DATA_SOURCE: process.env.EXPO_PUBLIC_DATA_SOURCE,
  EXPO_PUBLIC_GOOGLE_AUTH: process.env.EXPO_PUBLIC_GOOGLE_AUTH,
  EXPO_PUBLIC_SUPABASE_URL: process.env.EXPO_PUBLIC_SUPABASE_URL,
  EXPO_PUBLIC_SUPABASE_ANON_KEY: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
  EXPO_PUBLIC_APP_URL: process.env.EXPO_PUBLIC_APP_URL,
});

export const dataSource: DataSource = config.dataSource;

/** Nút "Tiếp tục với Google" (ADR-018) chỉ hiện khi đã cấu hình OAuth client ở Supabase. */
export const googleAuthEnabled = config.googleAuthEnabled;

let cached: PublicEnv | null = null;

/** Đọc lúc cần (không ở top-level) để chế độ mock chạy được khi chưa có biến Supabase. */
export function publicEnv(): PublicEnv {
  cached ??= parseMobileEnv({
    EXPO_PUBLIC_SUPABASE_URL: process.env.EXPO_PUBLIC_SUPABASE_URL,
    EXPO_PUBLIC_SUPABASE_ANON_KEY: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
    EXPO_PUBLIC_APP_URL: process.env.EXPO_PUBLIC_APP_URL,
  });
  return cached;
}

/** Địa chỉ trang công khai; chế độ mock không bắt buộc cấu hình. */
export function appUrl(): string {
  return process.env.EXPO_PUBLIC_APP_URL ?? 'https://shotbook.app';
}
