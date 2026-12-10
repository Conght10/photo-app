import { dataSource } from '@/lib/env';
import { ownerStore } from './store';

export type HomeRoute = '/today' | '/setup';

/**
 * Sau khi đăng nhập, server quyết định đi đâu (không theo nút "Đăng ký"/"Đăng nhập" đã bấm):
 * chưa có hồ sơ hoặc chưa có gói → thiết lập (quay lại bước còn thiếu, BF-01); còn lại → Hôm nay.
 * Bản mock không có tài khoản thật nên theo nút đã bấm. null = chưa tải được (hiện lỗi + thử lại).
 */
export async function homeRoute(hint: 'signUp' | 'signIn' = 'signIn'): Promise<HomeRoute | null> {
  if (dataSource === 'mock') return hint === 'signUp' ? '/setup' : '/today';
  const status = await ownerStore.refresh();
  if (status === 'noProfile') return '/setup';
  if (status !== 'ready') return null;
  return (ownerStore.getState().data?.packages.length ?? 0) === 0 ? '/setup' : '/today';
}
