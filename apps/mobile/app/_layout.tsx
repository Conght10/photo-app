import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { commonStrings } from '@/ui/strings';
import { color } from '@/ui/tokens';

const t = commonStrings.screens;

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerTintColor: color.neutral[900],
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
