import { weekdayOf, type LocalDate } from '@shotbook/shared';
import { useMemo, useSyncExternalStore } from 'react';
import type { BookingEvent, OwnerBooking } from '@/lib/booking-model';
import { appUrl, dataSource } from '@/lib/env';
import { supabase } from '@/lib/supabase';
import type { QueryState } from '@/lib/query-state';
import { createMockRepository } from './mock-repository';
import { createSupabaseRepository } from './supabase-repository';
import type {
  AvailabilityRule,
  OwnerClient,
  OwnerData,
  OwnerPackage,
  OwnerProfile,
  OwnerRepository,
  Result,
} from './types';

/**
 * Bộ nhớ dữ liệu của app thợ: tải toàn bộ một lần, ghi qua repository rồi tải lại (nguồn sự thật
 * là server — không tự sửa state theo kiểu lạc quan với tiền/trạng thái).
 * Màn hình chỉ dùng các hook dưới đây; không gọi Supabase trực tiếp.
 */
export type StoreStatus = 'idle' | 'loading' | 'ready' | 'noProfile' | 'error';
type State = { status: StoreStatus; data: OwnerData | null };

const mock = createMockRepository();
let repoInstance: OwnerRepository | null = null;
const repo = (): OwnerRepository =>
  (repoInstance ??= dataSource === 'supabase' ? createSupabaseRepository(supabase()) : mock.repo);

let state: State =
  dataSource === 'mock'
    ? { status: 'ready', data: mock.snapshot() }
    : { status: 'idle', data: null };
const listeners = new Set<() => void>();
const emit = (next: State) => {
  state = next;
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

let inflight: Promise<StoreStatus> | null = null;

async function refresh(): Promise<StoreStatus> {
  inflight ??= (async () => {
    if (!state.data) emit({ status: 'loading', data: null });
    try {
      const data = await repo().load();
      emit(data ? { status: 'ready', data } : { status: 'noProfile', data: null });
    } catch {
      // Giữ dữ liệu cũ nếu có (vd. mất mạng khi làm mới) — chỉ báo lỗi khi chưa có gì để hiện.
      emit(state.data ? { ...state, status: 'ready' } : { status: 'error', data: null });
    }
    return state.status;
  })().finally(() => {
    inflight = null;
  });
  return inflight;
}

/** Ghi xong thì tải lại để màn hình thấy đúng số liệu server tính (tiền đã nhận, trạng thái...). */
async function write<T>(run: (r: OwnerRepository) => Promise<Result<T>>): Promise<Result<T>> {
  const result = await run(repo());
  if (result.ok) await refresh();
  return result;
}

export const ownerStore = {
  getState: () => state,
  refresh,
  /** Làm mới nền (app quay lại, định kỳ, kéo xuống): chỉ khi đã có dữ liệu, không chen vào thiết lập/đăng xuất. */
  poll: (): Promise<StoreStatus> | undefined => (state.status === 'ready' ? refresh() : undefined),
  /** Đăng xuất: xoá dữ liệu của người trước khỏi bộ nhớ. */
  clear: () =>
    emit(
      dataSource === 'mock'
        ? { status: 'ready', data: mock.snapshot() }
        : { status: 'idle', data: null },
    ),
  checkSlug: (slug: string) => repo().checkSlug(slug),
  completeOnboarding: (input: Parameters<OwnerRepository['completeOnboarding']>[0]) =>
    write((r) => r.completeOnboarding(input)),
  createFirstPackage: (input: Parameters<OwnerRepository['createFirstPackage']>[0]) =>
    write((r) => r.createFirstPackage(input)),
  savePackage: (input: Parameters<OwnerRepository['savePackage']>[0]) =>
    write((r) => r.savePackage(input)),
  archivePackage: (id: string) => write((r) => r.archivePackage(id)),
  setNotifyPrefs: (prefs: Parameters<OwnerRepository['setNotifyPrefs']>[0]) =>
    write((r) => r.setNotifyPrefs(prefs)),
  setTrustedDirect: (enabled: boolean) => write((r) => r.setTrustedDirect(enabled)),
  getDiscoveryStatus: () => repo().getDiscoveryStatus(),
  setDiscovery: (enabled: boolean) => write((r) => r.setDiscovery(enabled)),
  approveBooking: (id: string) => write((r) => r.approveBooking(id)),
  /** Danh mục tĩnh: đọc thẳng, không đổi state của store. */
  listCategories: () => repo().listCategories(),
  setAvailability: (rules: Parameters<OwnerRepository['setAvailability']>[0]) =>
    write((r) => r.setAvailability(rules)),
  setDayOff: (...args: Parameters<OwnerRepository['setDayOff']>) =>
    write((r) => r.setDayOff(...args)),
  changeSlug: (slug: string) => write((r) => r.changeSlug(slug)),
  /** Không tải lại: hồ sơ đã bị ẩn, app đăng xuất ngay sau đó. */
  requestAccountDeletion: () => repo().requestAccountDeletion(),
  updateBank: (input: Parameters<OwnerRepository['updateBank']>[0]) =>
    write((r) => r.updateBank(input)),
  setBookingStatus: (...args: Parameters<OwnerRepository['setBookingStatus']>) =>
    write((r) => r.setBookingStatus(...args)),
  rotateBookingToken: (id: string) => write((r) => r.rotateBookingToken(id)),
  createManualBooking: (input: Parameters<OwnerRepository['createManualBooking']>[0]) =>
    write((r) => r.createManualBooking(input)),
  updateClient: (input: Parameters<OwnerRepository['updateClient']>[0]) =>
    write((r) => r.updateClient(input)),
  deleteClient: (id: string) => write((r) => r.deleteClient(id)),
  rescheduleBooking: (...args: Parameters<OwnerRepository['rescheduleBooking']>) =>
    write((r) => r.rescheduleBooking(...args)),
  registerDevice: (...args: Parameters<OwnerRepository['registerDevice']>) =>
    write((r) => r.registerDevice(...args)),
  /** Không tải lại: dùng ngay trước khi đăng xuất. */
  unregisterDevice: (token: string) => repo().unregisterDevice(token),
};

/** Chỉ dùng trong test (dữ liệu mẫu). */
export const mockData = {
  reset() {
    mock.reset();
    emit({ status: 'ready', data: mock.snapshot() });
  },
  replace(patch: Partial<OwnerData>) {
    mock.replace(patch);
    emit({ status: 'ready', data: mock.snapshot() });
  },
  patchProfile(patch: Partial<OwnerProfile>) {
    mockData.replace({ profile: { ...mock.snapshot().profile, ...patch } });
  },
  /** Mô phỏng server đòi xác nhận lại (BR-12) cho đổi tài khoản nhận cọc / xoá tài khoản. */
  setReauthRequired: (next: boolean) => mock.setReauthRequired(next),
  snapshot: () => mock.snapshot(),
};

// ---------------------------------------------------------------- hooks
const EMPTY_BOOKINGS: OwnerBooking[] = [];
const EMPTY_CLIENTS: OwnerClient[] = [];
const EMPTY_PACKAGES: OwnerPackage[] = [];
const EMPTY_RULES: AvailabilityRule[] = [];
const EMPTY_DAYS = new Set<string>();
const EMPTY_EVENTS: BookingEvent[] = [];
/** Trước khi tải xong (hiếm: cổng ở app/index.tsx đã chờ) — không hiện cảnh báo sai. */
const PLACEHOLDER_PROFILE: OwnerProfile = {
  displayName: '',
  slug: '',
  appUrl: appUrl(),
  bank: { bin: '', accountLast4: '', accountName: '' },
  bankChangedAt: null,
  slugChangedAt: null,
  pushEnabled: true,
  plan: 'free',
  notifyTomorrow: true,
  notifyNewReviews: true,
  allowTrustedDirect: true,
};

function useStore<T>(select: (s: State) => T): T {
  return useSyncExternalStore(subscribe, () => select(state));
}

export const useStoreStatus = () => useStore((s) => s.status);

export function useBookings(): QueryState<OwnerBooking[]> & { retry: () => void } {
  const status = useStore((s) => s.status);
  const bookings = useStore((s) => s.data?.bookings ?? EMPTY_BOOKINGS);
  const retry = () => void refresh();
  if (status === 'ready') return { status: 'success', data: bookings, retry };
  if (status === 'error') return { status: 'error', retry };
  return { status: 'loading', retry };
}

export const useProfile = () => useStore((s) => s.data?.profile ?? PLACEHOLDER_PROFILE);
/** Trạng thái Khám phá (M9): `null` trước khi tải xong. */
export const useDiscovery = () => useStore((s) => s.data?.discovery ?? null);
export const useClients = () => useStore((s) => s.data?.clients ?? EMPTY_CLIENTS);
export const usePackages = () => useStore((s) => s.data?.packages ?? EMPTY_PACKAGES);
export const useAvailability = () => useStore((s) => s.data?.availability ?? EMPTY_RULES);
export const useTimeOffDays = () => useStore((s) => s.data?.timeOffDays ?? EMPTY_DAYS);
export const useEvents = () => useStore((s) => s.data?.events ?? EMPTY_EVENTS);

/** Ngày nghỉ = ngày trong time_off hoặc thứ không có giờ rảnh (tô xám ở M4/M7). */
export function useIsDayOff(): (day: LocalDate) => boolean {
  const rules = useAvailability();
  const off = useTimeOffDays();
  return useMemo(() => {
    const working = new Set(rules.map((r) => r.weekday));
    return (day: LocalDate) => off.has(day) || !working.has(weekdayOf(day));
  }, [rules, off]);
}
