import { router } from 'expo-router';
import { auth } from '@/data/auth';
import { pushDevice } from '@/data/push';
import { ownerStore } from '@/data/store';

/**
 * Rời phiên: gỡ push của máy này, đăng xuất (global = mọi máy), xoá dữ liệu người trước khỏi bộ nhớ, về đăng nhập.
 * Không log gì (CLAUDE.md §3: không log token).
 */
export async function leaveSession(scope: 'local' | 'global' = 'local'): Promise<void> {
  await pushDevice.release();
  await (scope === 'global' ? auth.signOutEverywhere() : auth.signOut());
  ownerStore.clear();
  router.replace('/login');
}
