import type { BookingDraft } from '@/features/customer/booking-form';

/** Lý do mở K4 (docs/25 §1.4) — quyết tiêu đề màn. */
export const SIGN_IN_REASONS = [
  'hold',
  'save',
  'appointments',
  'saved',
  'account',
  'review',
  'report',
] as const;
export type SignInReason = (typeof SIGN_IN_REASONS)[number];

export const isSignInReason = (v: unknown): v is SignInReason =>
  typeof v === 'string' && (SIGN_IN_REASONS as readonly string[]).includes(v);

/**
 * Chỉ nhận đường dẫn nội bộ của app (bắt đầu bằng một dấu "/"): chặn "//host", "https://…" và "javascript:" để
 * `returnTo` không thành lối chuyển hướng ra ngoài.
 */
export function safeReturnTo(value: unknown, fallback = '/discover'): string {
  if (typeof value !== 'string') return fallback;
  if (!value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return fallback;
  return value;
}

export function signInHref(reason: SignInReason, returnTo: string): string {
  return `/sign-in?reason=${reason}&returnTo=${encodeURIComponent(safeReturnTo(returnTo))}`;
}

/**
 * Cổng đăng nhập cho hành động cần tài khoản (lưu thợ, viết đánh giá, báo cáo): chưa vào → mở K4 với `returnTo`
 * (sau khi đăng nhập quay lại đúng màn, khách bấm lại hành động); đã vào → chạy hành động.
 */
export function runGated(
  out: boolean,
  reason: SignInReason,
  returnTo: string,
  push: (href: string) => void,
  action: () => void,
): void {
  if (out) push(signInHref(reason, returnTo));
  else action();
}

/**
 * Bản nháp K3 giữ ở bộ nhớ tiến trình (chứa SĐT → không ghi đĩa, không log). Xoá khi giữ lịch xong, đăng xuất
 * hoặc thoát K3 có xác nhận. Google OAuth rời app nhưng không giết tiến trình; hết hạn giữ khi app bị đóng (Q2).
 */
let draft: BookingDraft | null = null;
export const bookingDraftStore = {
  get: (): BookingDraft | null => draft,
  set(next: BookingDraft): void {
    draft = next;
  },
  clear(): void {
    draft = null;
  },
};
