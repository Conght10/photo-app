import type { Database } from '@shotbook/shared';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { AppState, Platform } from 'react-native';
import { createChunkedStorage } from './chunked-storage';
import { publicEnv } from './env';

export type Db = SupabaseClient<Database>;

/** Native: Keychain/Keystore (docs/14 §3). Web (chỉ bản xem thử): localStorage mặc định của supabase-js. */
const nativeStorage = createChunkedStorage({
  getItem: (k) => SecureStore.getItemAsync(k),
  setItem: (k, v) => SecureStore.setItemAsync(k, v),
  deleteItem: (k) => SecureStore.deleteItemAsync(k),
});

let client: Db | null = null;

/** Chỉ dùng anon key (công khai, an toàn nhờ RLS). Không bao giờ đưa service_role vào app. */
export function supabase(): Db {
  if (client) return client;
  const env = publicEnv();
  const web = Platform.OS === 'web';
  client = createClient<Database>(env.supabaseUrl, env.supabaseAnonKey, {
    auth: {
      ...(web ? {} : { storage: nativeStorage }),
      persistSession: true,
      autoRefreshToken: true,
      // Web nhận ?code= từ Google sau khi chuyển hướng; native tự đổi code trong auth.ts.
      detectSessionInUrl: web,
      flowType: 'pkce',
    },
  });
  if (!web) {
    // Chỉ làm mới token khi app đang mở (khuyến nghị của Supabase cho React Native).
    const db = client;
    AppState.addEventListener('change', (state) => {
      if (state === 'active') void db.auth.startAutoRefresh();
      else void db.auth.stopAutoRefresh();
    });
  }
  return client;
}
