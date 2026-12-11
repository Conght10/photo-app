import { useEffect } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

/** Khoảng tải lại khi app đang mở. "Cần xử lý" không phụ thuộc push (docs/05 §5), nên phải tự làm mới. */
export const LIVE_REFRESH_MS = 30_000;

type AppStateLike = {
  currentState: string | null | undefined;
  addEventListener: (
    type: 'change',
    listener: (state: AppStateStatus) => void,
  ) => { remove: () => void };
};

type Deps = {
  refresh: () => unknown;
  appState: AppStateLike;
  intervalMs?: number;
};

/**
 * Tải lại ngay khi app quay lại foreground, rồi định kỳ trong lúc app đang mở.
 * Ở nền thì dừng hẳn (tiết kiệm pin/data; push lo phần báo khi app đóng).
 */
export function startLiveRefresh({ refresh, appState, intervalMs = LIVE_REFRESH_MS }: Deps) {
  let timer: ReturnType<typeof setInterval> | null = null;
  const stop = () => {
    if (timer !== null) clearInterval(timer);
    timer = null;
  };
  const start = () => {
    stop();
    timer = setInterval(() => void refresh(), intervalMs);
  };

  // Chưa biết trạng thái (một số nền tảng trả null lúc khởi động) → coi như đang mở.
  if ((appState.currentState ?? 'active') === 'active') start();
  let previous: string | null | undefined = appState.currentState;
  const sub = appState.addEventListener('change', (next) => {
    if (next === 'active' && previous !== 'active') {
      void refresh();
      start();
    } else if (next !== 'active') {
      stop();
    }
    previous = next;
  });

  return () => {
    stop();
    sub.remove();
  };
}

export function useLiveRefresh(enabled: boolean, refresh: () => unknown) {
  useEffect(() => {
    if (!enabled) return undefined;
    return startLiveRefresh({ refresh, appState: AppState });
  }, [enabled, refresh]);
}
