import { Redirect, Stack } from 'expo-router';
import { customerModeEnabled } from '@/lib/env';
import { backdrop } from '@/ui/tokens';

/** Nhóm màn chế độ Khách (docs/25 §1.6). Cờ tắt → không vào được, về cổng vào (app như bản chỉ-thợ). */
export default function CustomerLayout() {
  if (!customerModeEnabled) return <Redirect href="/" />;
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: backdrop.app.base[0] } }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="p/[slug]" />
      <Stack.Screen name="reviews/[slug]" />
      <Stack.Screen name="review/[bookingId]" />
      <Stack.Screen name="book/[slug]" />
      <Stack.Screen name="pay/[bookingId]" />
      <Stack.Screen name="appointments/[id]" />
      <Stack.Screen name="notifications" />
      <Stack.Screen name="search" />
      <Stack.Screen name="media/[slug]" />
      <Stack.Screen name="delete-account" />
      <Stack.Screen name="export-data" />
    </Stack>
  );
}
