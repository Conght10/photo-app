import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Linking, Platform } from 'react-native';
import { commonStrings } from '@/ui/strings';

export type PushPermission = 'granted' | 'denied' | 'undetermined';

/** Lớp mỏng quanh expo-notifications để logic ở data/push-device.ts test được bằng bản giả. */
export type PushPlatform = {
  /** iOS/Android máy thật — simulator/web không nhận được push. */
  supported: () => boolean;
  /** EAS projectId (app.json › extra.eas.projectId) — cần để lấy Expo push token. */
  projectId: () => string | null;
  os: () => 'ios' | 'android' | null;
  permission: () => Promise<{ status: PushPermission; canAskAgain: boolean }>;
  requestPermission: () => Promise<PushPermission>;
  token: (projectId: string) => Promise<string>;
  openSettings: () => Promise<void>;
};

// Expo Push gửi vào kênh 'default' khi tin không ghi channelId.
const ANDROID_CHANNEL = 'default';

export const expoPushPlatform: PushPlatform = {
  supported: () => (Platform.OS === 'ios' || Platform.OS === 'android') && Device.isDevice,
  projectId: () => {
    const extra = Constants.expoConfig?.extra as { eas?: { projectId?: unknown } } | undefined;
    const id = extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    return typeof id === 'string' && id.length > 0 ? id : null;
  },
  os: () => (Platform.OS === 'ios' || Platform.OS === 'android' ? Platform.OS : null),
  permission: async () => {
    const p = await Notifications.getPermissionsAsync();
    return { status: p.status as PushPermission, canAskAgain: p.canAskAgain };
  },
  requestPermission: async () => {
    // Android 13+: phải có kênh trước khi hỏi quyền thì hộp thoại mới hiện.
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(ANDROID_CHANNEL, {
        name: commonStrings.pushChannel,
        importance: Notifications.AndroidImportance.HIGH,
      });
    }
    const p = await Notifications.requestPermissionsAsync();
    return p.status as PushPermission;
  },
  token: async (projectId) => (await Notifications.getExpoPushTokenAsync({ projectId })).data,
  openSettings: () => Linking.openSettings(),
};
