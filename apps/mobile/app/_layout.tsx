import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
} from '@expo-google-fonts/plus-jakarta-sans';
import { useFonts } from 'expo-font';
import { router, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { auth, useAuth } from '@/data/auth';
import { useLiveRefresh } from '@/data/live-refresh';
import { usePushNotifications } from '@/data/push';
import { ownerStore, useStoreStatus } from '@/data/store';
import { dataSource } from '@/lib/env';
import { commonStrings } from '@/ui/strings';
import { color, fontFiles } from '@/ui/tokens';
import { ownerSettingsStrings as ownerSettings } from '@/features/settings/owner-strings';

const t = commonStrings.screens;

/**
 * Header: iOS dùng nền trong suốt + blur của hệ thống (kính, nội dung trượt bên dưới — ADR-016);
 * Android/web dùng nền trắng đặc để nhẹ và đủ tương phản.
 */
const headerChrome =
  Platform.OS === 'ios'
    ? { headerTransparent: true, headerBlurEffect: 'systemChromeMaterialLight' as const }
    : { headerStyle: { backgroundColor: color.surface } };

/** Đọc phiên đã lưu; hết phiên/đăng xuất → xoá dữ liệu người trước khỏi bộ nhớ và về M1. */
function useSessionWatcher() {
  const session = useAuth();
  const previous = useRef(session.status);
  useEffect(() => auth.init(), []);
  useEffect(() => {
    if (previous.current === 'signedIn' && session.status === 'signedOut') {
      ownerStore.clear();
      router.replace('/login');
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
    [fontFiles.regular]: PlusJakartaSans_400Regular,
    [fontFiles.medium]: PlusJakartaSans_500Medium,
    [fontFiles.semibold]: PlusJakartaSans_600SemiBold,
    [fontFiles.bold]: PlusJakartaSans_700Bold,
    [fontFiles.extrabold]: PlusJakartaSans_800ExtraBold,
  });
  // Lỗi nạp font thì vẫn chạy bằng font hệ thống, không chặn người dùng.
  if (!fontsLoaded && !fontError) return null;

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          ...headerChrome,
          headerShadowVisible: false,
          headerTintColor: color.neutral[900],
          headerTitleStyle: { fontFamily: fontFiles.semibold },
          headerBackTitle: commonStrings.back,
          contentStyle: { backgroundColor: color.neutral[50] },
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="login" options={{ headerShown: false }} />
        <Stack.Screen name="auth/callback" options={{ headerShown: false }} />
        <Stack.Screen name="setup" options={{ title: t.setup, headerBackVisible: false }} />
        <Stack.Screen name="booking/[id]" options={{ title: t.booking }} />
        <Stack.Screen name="booking/new" options={{ title: t.newBooking, presentation: 'modal' }} />
        <Stack.Screen name="client/[id]" options={{ title: t.client }} />
        <Stack.Screen name="bank-account" options={{ title: t.bankAccount }} />
        <Stack.Screen name="owner-packages" options={{ title: ownerSettings.packagesTitle }} />
        <Stack.Screen name="owner-availability" options={{ title: ownerSettings.availabilityTitle }} />
        <Stack.Screen name="share" options={{ title: t.share }} />
      </Stack>
    </SafeAreaProvider>
  );
}
