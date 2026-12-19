import { useEffect, useSyncExternalStore } from 'react';
import { customerRepo } from './customer-repository';
import type {
  CustomerFailure,
  CustomerMe,
  CustomerResult,
  EnsureProfileInput,
  ProfilePatch,
} from './customer-types';

/** Hồ sơ khách của người đang đăng nhập (`customer_get_me`), dùng chung K3/K7/K10/K12. */
export type MeStatus = 'idle' | 'loading' | 'ready' | 'none' | 'error';
type State = { status: MeStatus; me: CustomerMe | null };

let state: State = { status: 'idle', me: null };
const listeners = new Set<() => void>();
const emit = (next: State) => {
  state = next;
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

let inflight: Promise<void> | null = null;

async function refresh(): Promise<void> {
  inflight ??= (async () => {
    if (!state.me) emit({ status: 'loading', me: null });
    const r = await customerRepo().getMe();
    if (r.ok) emit({ status: 'ready', me: r.value });
    else if (r.error === 'ACCOUNT_REQUIRED') emit({ status: 'none', me: null });
    else emit(state.me ? { ...state, status: 'ready' } : { status: 'error', me: null });
  })().finally(() => {
    inflight = null;
  });
  return inflight;
}

async function applied(r: CustomerResult<CustomerMe>): Promise<CustomerResult<CustomerMe>> {
  if (r.ok) emit({ status: 'ready', me: r.value });
  return r;
}

export const customerMe = {
  getState: () => state,
  refresh,
  /** K4: tạo hồ sơ khách + ghi đồng ý điều khoản (idempotent). */
  ensure: async (input: EnsureProfileInput) => applied(await customerRepo().ensureProfile(input)),
  update: async (patch: ProfilePatch) => applied(await customerRepo().updateProfile(patch)),
  /** Đăng xuất: bỏ dữ liệu của người trước. */
  clear: () => emit({ status: 'idle', me: null }),
};

/** Tải hồ sơ khách khi đã đăng nhập; chưa đăng nhập → luôn `idle`. */
export function useCustomerMe(signedIn: boolean): State {
  const current = useSyncExternalStore(subscribe, () => state);
  useEffect(() => {
    if (signedIn && state.status === 'idle') void refresh();
  }, [signedIn, current.status]);
  return signedIn ? current : { status: 'idle', me: null };
}

export type { CustomerFailure };
