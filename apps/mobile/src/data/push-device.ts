import type { PushPlatform } from '@/lib/notifications';
import type { Result } from './types';

/**
 * Kết quả khi thợ bấm "Thông báo":
 * enabled — đã gắn máy này; blocked — đã từ chối hẳn, mở Cài đặt hệ thống; denied — vừa từ chối;
 * unsupported — simulator/web; unconfigured — bản build chưa có EAS projectId; error — mạng/máy chủ.
 */
export type PushOutcome =
  'enabled' | 'denied' | 'blocked' | 'unsupported' | 'unconfigured' | 'error';

type Deps = {
  platform: PushPlatform;
  register: (token: string, os: 'ios' | 'android') => Promise<Result>;
  unregister: (token: string) => Promise<Result>;
};

/**
 * Gắn/gỡ Expo push token của máy này với tài khoản thợ.
 * Không hỏi quyền lúc mở app: chỉ hỏi khi thợ bấm bật (docs/05 M9); mở app thì chỉ đồng bộ lặng lẽ
 * nếu quyền đã có (token có thể đổi sau khi cài lại app).
 */
export function createPushDevice({ platform, register, unregister }: Deps) {
  let current: string | null = null;

  async function attach(): Promise<PushOutcome> {
    const projectId = platform.projectId();
    const os = platform.os();
    if (!projectId) return 'unconfigured';
    if (!os) return 'unsupported';
    try {
      const token = await platform.token(projectId);
      if (token === current) return 'enabled';
      const r = await register(token, os);
      if (!r.ok) return 'error';
      current = token;
      return 'enabled';
    } catch {
      return 'error';
    }
  }

  return {
    /** Bật theo yêu cầu của thợ: hỏi quyền nếu chưa hỏi; đã chặn hẳn thì mở Cài đặt hệ thống. */
    async enable(): Promise<PushOutcome> {
      if (!platform.supported()) return 'unsupported';
      if (!platform.projectId()) return 'unconfigured';
      try {
        const now = await platform.permission();
        if (now.status !== 'granted') {
          if (now.status === 'denied' && !now.canAskAgain) {
            await platform.openSettings();
            return 'blocked';
          }
          if ((await platform.requestPermission()) !== 'granted') return 'denied';
        }
      } catch {
        return 'error';
      }
      return attach();
    },

    /** Mở app / đăng nhập: chỉ gắn khi quyền đã có sẵn, không bao giờ hiện hộp thoại. */
    async sync(): Promise<PushOutcome | null> {
      if (!platform.supported()) return null;
      try {
        if ((await platform.permission()).status !== 'granted') return null;
      } catch {
        return null;
      }
      return attach();
    },

    /** Trước khi đăng xuất: push của tài khoản này không còn tới máy này. Lỗi mạng thì bỏ qua. */
    async release(): Promise<void> {
      const token = current;
      current = null;
      if (token) await unregister(token);
    },
  };
}

export type PushDevice = ReturnType<typeof createPushDevice>;
