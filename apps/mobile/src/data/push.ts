import * as Notifications from 'expo-notifications';
import { router, type Href } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import { expoPushPlatform } from '@/lib/notifications';
import { createPushDevice } from './push-device';
import { ownerStore } from './store';

export const pushDevice = createPushDevice({
  platform: expoPushPlatform,
  register: (token, os) => ownerStore.registerDevice(token, os),
  unregister: (token) => ownerStore.unregisterDevice(token),
});

// Web (bản demo) không có push: không gọi vào expo-notifications. Chọn cố định theo nền tảng nên
// vẫn đúng quy tắc hooks.
const useLastResponse: () => Notifications.NotificationResponse | null | undefined =
  Platform.OS === 'web' ? () => null : Notifications.useLastNotificationResponse;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Màn hình mở khi thợ chạm vào push. `data` chỉ có kind + bookingId (docs/04 §6), dữ liệu thật
 * luôn tải lại qua API có RLS — không tin nội dung push.
 */
export function routeForPush(data: unknown): Href | null {
  if (typeof data !== 'object' || data === null) return null;
  const { kind, bookingId } = data as { kind?: unknown; bookingId?: unknown };
  if (typeof bookingId === 'string' && UUID.test(bookingId)) return `/booking/${bookingId}`;
  if (kind === 'bank_changed') return '/bank-account';
  return null;
}

/**
 * Gắn ở layout gốc khi đã đăng nhập và có hồ sơ: đồng bộ token (không hỏi quyền), hiện push khi app
 * đang mở, tải lại dữ liệu khi có push, và mở đúng lịch khi chạm (kể cả lúc app đang tắt).
 */
export function usePushNotifications(ready: boolean) {
  const handled = useRef<string | null>(null);
  const last = useLastResponse();

  useEffect(() => {
    if (!ready || !expoPushPlatform.supported()) return undefined;
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
    void pushDevice.sync();
    const sub = Notifications.addNotificationReceivedListener(() => void ownerStore.poll());
    return () => sub.remove();
  }, [ready]);

  useEffect(() => {
    if (!ready || !last) return;
    const id = last.notification.request.identifier;
    if (handled.current === id) return;
    handled.current = id;
    void ownerStore.poll();
    const href = routeForPush(last.notification.request.content.data);
    if (href) router.push(href);
  }, [ready, last]);
}
