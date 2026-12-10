import { useSyncExternalStore } from 'react';
import type { OwnerBooking } from '@/lib/booking-model';
import { useMockQuery, type QueryState } from '@/lib/use-mock-query';
import { mockBookings, mockProfile, type MockProfile } from './data';

/**
 * Store trong bộ nhớ cho bản xem thử: thao tác ở M5/M6/M7 cập nhật được danh sách ở M3/M4.
 * Khi nối Supabase, thay bằng RPC owner_* + cache truy vấn; các màn hình chỉ phụ thuộc hook bên dưới.
 */
type State = { bookings: OwnerBooking[]; profile: MockProfile };

let state: State = { bookings: [...mockBookings], profile: mockProfile };
const listeners = new Set<() => void>();

function emit(next: State) {
  state = next;
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const mockStore = {
  getState: () => state,
  updateBooking(id: string, patch: Partial<OwnerBooking>) {
    emit({ ...state, bookings: state.bookings.map((b) => (b.id === id ? { ...b, ...patch } : b)) });
  },
  addBooking(booking: OwnerBooking) {
    emit({ ...state, bookings: [...state.bookings, booking] });
  },
  updateProfile(patch: Partial<MockProfile>) {
    emit({ ...state, profile: { ...state.profile, ...patch } });
  },
  /** Chỉ dùng trong test. */
  replaceBookings(bookings: OwnerBooking[]) {
    emit({ ...state, bookings });
  },
  /** Chỉ dùng trong test. */
  reset() {
    emit({ bookings: [...mockBookings], profile: mockProfile });
  },
};

function useStore<T>(select: (s: State) => T): T {
  return useSyncExternalStore(subscribe, () => select(state));
}

/** Dữ liệu booking kèm trạng thái tải giả lập (để màn hình có skeleton/lỗi/thử lại). */
export function useBookings(): QueryState<OwnerBooking[]> & { retry: () => void } {
  const gate = useMockQuery(() => true);
  const bookings = useStore((s) => s.bookings);
  return gate.status === 'success'
    ? { status: 'success', data: bookings, retry: gate.retry }
    : gate;
}

export function useProfile(): MockProfile {
  return useStore((s) => s.profile);
}
