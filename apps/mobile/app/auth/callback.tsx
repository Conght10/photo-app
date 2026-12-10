import { Redirect } from 'expo-router';

/**
 * Đích chuyển hướng của Google OAuth (shotbook://auth/callback). Trình duyệt hệ thống đã trả mã cho
 * auth-supabase.ts; nếu hệ điều hành vẫn mở link này trong app thì chỉ quay về cổng điều hướng.
 */
export default function AuthCallback() {
  return <Redirect href="/" />;
}
