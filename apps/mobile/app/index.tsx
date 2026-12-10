import { Redirect } from 'expo-router';

// Bản xem thử chưa có phiên đăng nhập thật → luôn bắt đầu từ M1.
export default function Index() {
  return <Redirect href="/login" />;
}
