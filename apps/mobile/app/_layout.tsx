import {
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
} from '@expo-google-fonts/plus-jakarta-sans';
import { useFonts } from 'expo-font';
import { router, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { getAppMode, loadAppMode } from '@/data/app-mode-store';
import { auth, useAuth } from '@/data/auth';
import { customerMe } from '@/data/customer-me-store';
import { useLiveRefresh } from '@/data/live-refresh';
import { usePushNotifications } from '@/data/push';
import { ownerStore, useStoreStatus } from '@/data/store';
import { signedOutHref } from '@/lib/app-mode';
import { customerModeEnabled, dataSource } from '@/lib/env';
import { initSentry } from '@/lib/sentry';
import { ToastProvider } from '@/ui/Toast';
import { backdrop, fontFiles } from '@/ui/tokens';

// Tắt hẳn khi chưa có EXPO_PUBLIC_SENTRY_DSN; lỗi khởi tạo không được làm app dừng.
void initSentry().catch(() => undefined);

/** Đọc phiên đã lưu; hết phiên/đăng xuất → xoá dữ liệu người trước khỏi bộ nhớ và về M1. */
function useSessionWatcher() {
  const session = useAuth();
  const previous = useRef(session.status);
  useEffect(() => auth.init(), []);
  useEffect(() => {
    if (customerModeEnabled) void loadAppMode();
  }, []);
  useEffect(() => {
    if (previous.current === 'signedIn' && session.status === 'signedOut') {
      ownerStore.clear();
      if (customerModeEnabled) customerMe.clear();
      router.replace(signedOutHref(customerModeEnabled, getAppMode()));
    }
    previous.current = session.status;
  }, [session.status]);
  // Khách báo đã chuyển / hết hạn giữ chỗ phải hiện ở "Cần xử lý" mà không cần mở lại app.
  useLiveRefresh(dataSource === 'supabase' && session.status === 'signedIn', ownerStore.poll);
  const storeStatus = useStoreStatus();
  usePushNotifications(
    dataSource === 'supabase' && session.status === 'signedIn' && storeStatus === 'ready',
  );
}

export default function RootLayout() {
  useSessionWatcher();
  const [fontsLoaded, fontError] = useFonts({
    [fontFiles.bold]: PlusJakartaSans_700Bold,
    [fontFiles.extrabold]: PlusJakartaSans_800ExtraBold,
  });
  // Lỗi nạp font thì vẫn chạy bằng font hệ thống, không chặn người dùng.
  if (!fontsLoaded && !fontError) return null;

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <ToastProvider>
        {/* Không có header gốc: mỗi màn tự vẽ thanh trên cùng (`Screen back`/`topRight`, docs/19 §4).
          Cử chỉ vuốt + nút Back phần cứng vẫn do Stack xử lý (pop màn hiện tại). */}
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: backdrop.app.base[0] },
          }}
        >
          <Stack.Screen name="index" />
          <Stack.Screen name="(tabs)" options={{ gestureEnabled: false }} />
          <Stack.Screen name="login" />
          <Stack.Screen name="welcome" />
          <Stack.Screen name="sign-in" />
          <Stack.Screen name="(customer)" />
          <Stack.Screen name="auth/callback" />
          <Stack.Screen name="b/[token]" />
          <Stack.Screen name="setup" options={{ gestureEnabled: false }} />
          <Stack.Screen name="booking/[id]" />
          <Stack.Screen name="booking/new" options={{ presentation: 'modal' }} />
          <Stack.Screen name="booking/reschedule" />
          <Stack.Screen name="client/[id]" />
          <Stack.Screen name="bank-account" />
          <Stack.Screen name="change-slug" />
          <Stack.Screen name="delete-account" />
          <Stack.Screen name="owner-packages" />
          <Stack.Screen name="owner-availability" />
          <Stack.Screen name="share" />
          <Stack.Screen name="public-profile" />
          <Stack.Screen name="portfolio" />
          <Stack.Screen name="verification" />
          <Stack.Screen name="owner-reviews" />
        </Stack>
      </ToastProvider>
    </SafeAreaProvider>
  );
}
