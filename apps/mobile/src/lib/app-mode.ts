/** Chế độ app (docs/25 §1.1, §1.3): lưu cục bộ, không gửi server. */
export type AppMode = 'customer' | 'owner';

export function isAppMode(value: unknown): value is AppMode {
  return value === 'customer' || value === 'owner';
}

export type EntryInput = {
  /** `EXPO_PUBLIC_CUSTOMER_MODE`. */
  flag: boolean;
  /** `null` = chưa chọn (lần đầu). */
  mode: AppMode | null;
  signedIn: boolean;
  /** Đã đăng nhập mà chưa có chế độ (cài lại máy): có hồ sơ thợ không? `null` = chưa biết. */
  hasOwnerProfile: boolean | null;
};

export type EntryDecision =
  /** Luồng cũ (chỉ thợ): `app/index.tsx` giữ nguyên hành vi. */
  { kind: 'legacy' } | { kind: 'redirect'; href: '/welcome' | '/discover' } | { kind: 'loading' };

/**
 * Cổng vào app (docs/25 §1.3). Cờ tắt → luôn luồng cũ. Có chế độ thợ → luồng cũ (M1/M2/M3 do phiên quyết).
 * Đã đăng nhập, chưa có chế độ: có hồ sơ thợ → thợ trước; không → khách.
 */
export function decideEntry({ flag, mode, signedIn, hasOwnerProfile }: EntryInput): EntryDecision {
  if (!flag) return { kind: 'legacy' };
  if (mode === 'owner') return { kind: 'legacy' };
  if (mode === 'customer') return { kind: 'redirect', href: '/discover' };
  if (!signedIn) return { kind: 'redirect', href: '/welcome' };
  if (hasOwnerProfile === null) return { kind: 'loading' };
  return hasOwnerProfile ? { kind: 'legacy' } : { kind: 'redirect', href: '/discover' };
}

/** Đích sau khi đăng xuất / mất phiên. Cờ tắt hoặc đang ở chế độ thợ → màn đăng nhập thợ. */
export function signedOutHref(flag: boolean, mode: AppMode | null): '/login' | '/discover' {
  return flag && mode === 'customer' ? '/discover' : '/login';
}

/**
 * Nơi đến sau khi đổi chế độ (docs/25 M17): sang khách → Khám phá (xem được cả khi chưa đăng nhập);
 * sang thợ → M1 nếu chưa có phiên, còn lại theo `homeRoute()` (Thiết lập nếu chưa có hồ sơ, không thì Hôm nay).
 */
export function destinationFor(
  to: AppMode,
  signedIn: boolean,
  ownerHome: '/today' | '/setup' | null,
): '/discover' | '/login' | '/today' | '/setup' {
  if (to === 'customer') return '/discover';
  if (!signedIn) return '/login';
  return ownerHome ?? '/login';
}
