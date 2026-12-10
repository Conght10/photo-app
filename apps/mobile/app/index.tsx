import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { useAuth } from '@/data/auth';
import { homeRoute, type HomeRoute } from '@/data/session';
import { dataSource } from '@/lib/env';
import { QueryView } from '@/ui/QueryView';
import { Screen } from '@/ui/Screen';

/**
 * Cổng vào app: chưa đăng nhập → M1; đã đăng nhập → server quyết định Thiết lập (thiếu hồ sơ/gói)
 * hay Hôm nay. Bản mock luôn bắt đầu từ M1 để xem trọn luồng.
 */
export default function Index() {
  const session = useAuth();
  const [target, setTarget] = useState<HomeRoute | 'error' | null>(null);
  const [attempt, setAttempt] = useState(0);
  const userId = session.user?.id;

  useEffect(() => {
    if (dataSource === 'mock' || !userId) return;
    let alive = true;
    setTarget(null);
    void homeRoute().then((route) => {
      if (alive) setTarget(route ?? 'error');
    });
    return () => {
      alive = false;
    };
  }, [userId, attempt]);

  if (dataSource === 'mock' || session.status === 'signedOut') return <Redirect href="/login" />;
  if (target && target !== 'error') return <Redirect href={target} />;
  return (
    <Screen>
      <QueryView
        state={target === 'error' ? { status: 'error' } : { status: 'loading' }}
        onRetry={() => setAttempt((n) => n + 1)}
      >
        {() => null}
      </QueryView>
    </Screen>
  );
}
