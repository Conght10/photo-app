import { useCallback, useEffect, useState } from 'react';
import { customerPushDevice } from '@/data/customer-push';
import { expoPushPlatform } from '@/lib/notifications';

/** Trạng thái quyền thông báo cho K12 (docs/25): chưa hỏi · đã chặn hẳn · đang bật · máy không hỗ trợ. */
export type PushPermissionView = 'loading' | 'ask' | 'blocked' | 'on' | 'unsupported';

export function usePushPermission() {
  const [view, setView] = useState<PushPermissionView>('loading');
  const [failed, setFailed] = useState(false);

  const read = useCallback(async () => {
    if (!expoPushPlatform.supported()) return setView('unsupported');
    try {
      const p = await expoPushPlatform.permission();
      setView(
        p.status === 'granted' ? 'on' : p.status === 'denied' && !p.canAskAgain ? 'blocked' : 'ask',
      );
    } catch {
      setView('unsupported');
    }
  }, []);
  useEffect(() => void read(), [read]);

  /** Hỏi quyền CHỈ khi khách bấm "Bật" (không hỏi lúc mở app). */
  const enable = async () => {
    setFailed(false);
    const outcome = await customerPushDevice.enable();
    if (outcome === 'error' || outcome === 'unconfigured') setFailed(true);
    await read();
  };
  const openSettings = () => void expoPushPlatform.openSettings();
  return { view, failed, enable: () => void enable(), openSettings };
}
