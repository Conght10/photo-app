import * as SecureStore from 'expo-secure-store';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import { isAppMode, type AppMode } from '@/lib/app-mode';

/**
 * `app_mode` lưu cục bộ (docs/25 §1.1). Native: SecureStore; web/test: chỉ trong bộ nhớ.
 * `loaded=false` cho tới khi đọc xong — cổng vào chờ để không nháy K0.
 */
const KEY = 'shotbook.app_mode';
const SEEN_KEY = (mode: AppMode) => `shotbook.switch_seen.${mode}`;

type State = { mode: AppMode | null; loaded: boolean };
let state: State = { mode: null, loaded: Platform.OS === 'web' };
/** Đã thấy Sheet giải thích khi đổi sang chế độ này (M17: chỉ hiện lần đầu trên máy). */
const seen = new Set<AppMode>();
const listeners = new Set<() => void>();
const emit = (next: State) => {
  state = next;
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

let loading: Promise<void> | null = null;
/** Đọc một lần khi app mở. Lỗi đọc = coi như chưa chọn. */
export function loadAppMode(): Promise<void> {
  if (state.loaded) return Promise.resolve();
  loading ??= SecureStore.getItemAsync(KEY)
    .then(async (raw) => {
      await loadSeen();
      return raw;
    })
    .then((raw) => emit({ mode: isAppMode(raw) ? raw : null, loaded: true }))
    .catch(() => emit({ mode: null, loaded: true }));
  return loading;
}

export function getAppMode(): AppMode | null {
  return state.mode;
}

export function setAppMode(mode: AppMode): void {
  emit({ mode, loaded: true });
  if (Platform.OS !== 'web') void SecureStore.setItemAsync(KEY, mode).catch(() => undefined);
}

export function useAppMode(): State {
  return useSyncExternalStore(subscribe, () => state);
}

/** Chỉ dùng trong test. */
export function resetAppMode(): void {
  loading = null;
  seen.clear();
  emit({ mode: null, loaded: true });
}

export const hasSeenSwitchSheet = (to: AppMode): boolean => seen.has(to);

export function markSwitchSheetSeen(to: AppMode): void {
  seen.add(to);
  if (Platform.OS !== 'web')
    void SecureStore.setItemAsync(SEEN_KEY(to), '1').catch(() => undefined);
}

async function loadSeen(): Promise<void> {
  for (const mode of ['customer', 'owner'] as const) {
    if ((await SecureStore.getItemAsync(SEEN_KEY(mode)).catch(() => null)) === '1') seen.add(mode);
  }
}
