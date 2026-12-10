import {
  BeVietnamPro_400Regular,
  BeVietnamPro_500Medium,
  BeVietnamPro_600SemiBold,
  BeVietnamPro_700Bold,
} from '@expo-google-fonts/be-vietnam-pro';
import { NotoSerif_600SemiBold } from '@expo-google-fonts/noto-serif';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Platform } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { commonStrings } from '@/ui/strings';
import { color, fontFiles } from '@/ui/tokens';

const t = commonStrings.screens;

/**
 * Header: iOS dùng nền trong suốt + blur của hệ thống (kính, nội dung trượt bên dưới — ADR-016);
 * Android/web dùng nền trắng đặc để nhẹ và đủ tương phản.
 */
const headerChrome =
  Platform.OS === 'ios'
    ? { headerTransparent: true, headerBlurEffect: 'systemChromeMaterialLight' as const }
    : { headerStyle: { backgroundColor: color.surface } };

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    [fontFiles.regular]: BeVietnamPro_400Regular,
    [fontFiles.medium]: BeVietnamPro_500Medium,
    [fontFiles.semibold]: BeVietnamPro_600SemiBold,
    [fontFiles.bold]: BeVietnamPro_700Bold,
    [fontFiles.display]: NotoSerif_600SemiBold,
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
        <Stack.Screen name="setup" options={{ title: t.setup, headerBackVisible: false }} />
        <Stack.Screen name="booking/[id]" options={{ title: t.booking }} />
        <Stack.Screen name="booking/new" options={{ title: t.newBooking, presentation: 'modal' }} />
        <Stack.Screen name="client/[id]" options={{ title: t.client }} />
        <Stack.Screen name="bank-account" options={{ title: t.bankAccount }} />
        <Stack.Screen name="share" options={{ title: t.share }} />
      </Stack>
    </SafeAreaProvider>
  );
}
