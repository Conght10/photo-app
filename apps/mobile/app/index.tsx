import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { loadAppMode, setAppMode, useAppMode } from '@/data/app-mode-store';
import { useAuth } from '@/data/auth';
import { homeRoute, type HomeRoute } from '@/data/session';
import { ownerStore } from '@/data/store';
import { decideEntry } from '@/lib/app-mode';
import { customerModeEnabled, dataSource } from '@/lib/env';
import { QueryView } from '@/ui/QueryView';
import { Screen } from '@/ui/Screen';

/**
 * Cổng vào app: chưa đăng nhập → M1; đã đăng nhập → server quyết định Thiết lập (thiếu hồ sơ/gói)
 * hay Hôm nay. Bản mock luôn bắt đầu từ M1 để xem trọn luồng.
 */
function LegacyIndex() {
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

/**
 * Cổng vào khi bật chế độ Khách (docs/25 §1.3): chưa chọn chế độ → K0; khách → Khám phá; thợ → luồng cũ ở trên.
 * Cờ tắt → đúng luồng cũ, không đọc `app_mode`.
 */
function ModeIndex() {
  const session = useAuth();
  const { mode, loaded } = useAppMode();
  const signedIn = session.status === 'signedIn';
  const [hasOwnerProfile, setHasOwnerProfile] = useState<boolean | null>(null);

  useEffect(() => void loadAppMode(), []);
  useEffect(() => {
    // Cài lại máy (đã đăng nhập, chưa có chế độ): có hồ sơ thợ → thợ trước (docs/25 §1.3).
    if (!loaded || mode !== null || !signedIn) return;
    if (dataSource === 'mock') return setHasOwnerProfile(true);
    let alive = true;
    void ownerStore.refresh().then((status) => {
      if (alive) setHasOwnerProfile(status === 'ready');
    });
    return () => {
      alive = false;
    };
  }, [loaded, mode, signedIn]);

  if (!loaded || session.status === 'loading') return <Loading />;
  const decision = decideEntry({ flag: true, mode, signedIn, hasOwnerProfile });
  if (decision.kind === 'redirect') return <Redirect href={decision.href} />;
  if (decision.kind === 'loading') return <Loading />;
  if (mode === null && signedIn) setAppMode('owner');
  return <LegacyIndex />;
}

function Loading() {
  return (
    <Screen>
      <QueryView state={{ status: 'loading' }} onRetry={() => undefined}>
        {() => null}
      </QueryView>
    </Screen>
  );
}

export default function Index() {
  return customerModeEnabled ? <ModeIndex /> : <LegacyIndex />;
}
