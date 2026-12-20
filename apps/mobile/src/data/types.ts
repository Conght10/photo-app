import type { BookingStatus, PackageIncludes } from '@shotbook/shared';
import type { ManualBookingDraft } from '@/features/booking/manual-booking-form';
import type { BookingEvent, OwnerBooking } from '@/lib/booking-model';

/** Hồ sơ thợ phía app (camelCase). Số tài khoản đầy đủ không giữ trong state, chỉ 4 số cuối. */
export type OwnerProfile = {
  displayName: string;
  slug: string;
  appUrl: string;
  bank: { bin: string; accountLast4: string; accountName: string } | null;
  bankChangedAt: string | null;
  /** Lần đổi link đặt lịch gần nhất (BF-12: 30 ngày/lần); null = chưa đổi. */
  slugChangedAt: string | null;
  pushEnabled: boolean;
  plan: 'free' | 'pro';
  /** Tuỳ chọn push (docs/28 §2.16): nhắc lịch ngày mai, có đánh giá mới. Mặc định bật. */
  notifyTomorrow: boolean;
  notifyNewReviews: boolean;
  allowTrustedDirect?: boolean;
};

export type OwnerClient = { id: string; name: string; phone: string; privateNote: string | null };

export type OwnerPackage = {
  id: string;
  name: string;
  priceVnd: number;
  durationMin: number;
  depositPercent: number;
  /** "Gói gồm" (docs/28 §2.5); thiếu = gói cũ chưa ghi (BR-43). */
  includes?: PackageIncludes;
  /** "Mô tả cho khách" (≤ 500 ký tự); thiếu = chưa viết. */
  description?: string;
  /** Đang nhận đặt (packages.active); thiếu = true. false = khách không thấy gói. */
  active?: boolean;
  requiresApproval?: boolean;
};

/** Thể loại chụp (`shoot_categories`, chỉ hàng active). */
export type ShootCategory = { id: number; name: string };

/** weekday 0 = CN; giờ "HH:MM" theo múi giờ của hồ sơ. */
export type AvailabilityRule = { weekday: number; start: string; end: string };

/** `owner_get_discovery_status` (M9/M14). `checklist` đủ 10 mã §2.6.1 (đạt cả thiếu); vắng = chỉ có `blockedReasons`. */
export type OwnerDiscovery = {
  enabled: boolean;
  isListed: boolean;
  state: 'live' | 'paused' | 'off' | 'suspended';
  blockedReasons: string[];
  checklist?: { code: string; ok: boolean }[];
  completeness?: { done: number; total: number };
  approvedSamples?: number;
  neededSamples?: number;
};

export type OwnerData = {
  profile: OwnerProfile;
  bookings: OwnerBooking[];
  clients: OwnerClient[];
  packages: OwnerPackage[];
  discovery: OwnerDiscovery;
  availability: AvailabilityRule[];
  /** Ngày nghỉ (LocalDate "YYYY-MM-DD"). */
  timeOffDays: Set<string>;
  events: BookingEvent[];
};

/** Mã lỗi của RPC (docs/04 §5) cộng lỗi mạng phía app. */
export type RepoError =
  | 'SLUG_UNAVAILABLE'
  | 'SLUG_COOLDOWN'
  | 'PHONE_TAKEN'
  | 'PHONE_OF_DELETED_CLIENT'
  | 'CLIENT_HAS_ACTIVE_BOOKING'
  | 'REAUTH_REQUIRED'
  | 'SLOT_TAKEN'
  | 'INVALID_TRANSITION'
  | 'VALIDATION'
  | 'NOT_FOUND'
  | 'FORBIDDEN'
  | 'NETWORK';

export type Result<T = undefined> = { ok: true; value: T } | { ok: false; error: RepoError };

/** Bản nháp đã kiểm tra ở M7; server vẫn tính lại giá từ packages (BR-01). */
export type ManualBookingInput = ManualBookingDraft;

export type PackageInput = {
  /** Có id = sửa, không có = tạo mới. */
  id?: string;
  name: string;
  priceVnd: number;
  durationMin: number;
  depositPercent: number;
  includes?: PackageIncludes;
  description?: string;
  active?: boolean;
  requiresApproval?: boolean;
};

export type ClientUpdateInput = { id: string; name: string; phone: string; note: string | null };

export type FirstPackageInput = { name: string; priceVnd: number; durationMin: number };

/**
 * Mọi đọc/ghi của app thợ đi qua đây. Ghi nhạy cảm (trạng thái, tiền, slug, ngân hàng) chỉ qua RPC
 * owner_* (CLAUDE.md §3); bảng packages/availability_rules ghi thẳng nhờ RLS chủ sở hữu.
 */
export interface OwnerRepository {
  /** null = đã đăng nhập nhưng chưa có hồ sơ (chưa xong bước 1/3 của BF-01). */
  load(): Promise<OwnerData | null>;
  checkSlug(slug: string): Promise<Result<boolean>>;
  completeOnboarding(input: { slug: string; displayName: string }): Promise<Result>;
  /** Gói đầu tiên + giờ rảnh mặc định T2–T7 09:00–18:00 nếu chưa có (BF-01 bước 2/3). */
  createFirstPackage(input: FirstPackageInput): Promise<Result>;
  /** Tạo/sửa gói (ghi thẳng bảng packages nhờ RLS; giá cọc vẫn do server tính lại, BR-01). */
  savePackage(input: PackageInput): Promise<Result>;
  /** Thể loại đang dùng được, để chọn ở M13. */
  listCategories(): Promise<Result<ShootCategory[]>>;
  /** Bật/tắt push nhắc ngày mai / đánh giá mới (ghi thẳng cột profiles.notify_*, docs/28 §2.16). */
  setNotifyPrefs(prefs: { notifyTomorrow?: boolean; notifyNewReviews?: boolean }): Promise<Result>;
  setTrustedDirect(enabled: boolean): Promise<Result>;
  getDiscoveryStatus(): Promise<Result<OwnerDiscovery>>;
  setDiscovery(enabled: boolean): Promise<Result<OwnerDiscovery>>;
  approveBooking(id: string): Promise<Result>;
  /** Ẩn gói (active=false); booking cũ giữ nguyên snapshot tên/giá. */
  archivePackage(id: string): Promise<Result>;
  /** Thay toàn bộ giờ rảnh theo tuần. Mỗi ngày tối đa vài khoảng, end > start, không chồng nhau. */
  setAvailability(rules: AvailabilityRule[]): Promise<Result>;
  /** Đánh dấu/bỏ đánh dấu cả một ngày nghỉ (LocalDate theo múi giờ hồ sơ). */
  setDayOff(day: string, off: boolean): Promise<Result>;
  /** BF-12: đổi link đặt lịch (30 ngày/lần → SLUG_COOLDOWN; trùng/cấm → SLUG_UNAVAILABLE). Slug cũ chuyển hướng 90 ngày. */
  changeSlug(slug: string): Promise<Result>;
  /** BF-13: yêu cầu xoá tài khoản (cần xác nhận lại ≤10 phút, BR-12 → REAUTH_REQUIRED). Server ẩn hồ sơ ngay, thu hồi phiên, xoá cứng sau 30 ngày. */
  requestAccountDeletion(): Promise<Result>;
  updateBank(input: { bin: string; accountNo: string; accountName: string }): Promise<Result>;
  setBookingStatus(
    id: string,
    to: Exclude<BookingStatus, 'awaiting_deposit' | 'pending_confirmation' | 'expired'>,
    extra?: { amountVnd?: number; refundVnd?: number; note?: string },
  ): Promise<Result>;
  /** BF-04: tạo lại token trang khách (/b/<token>); link cũ ngừng mở được. Trả token mới để chia sẻ. */
  rotateBookingToken(id: string): Promise<Result<{ publicToken: string }>>;
  createManualBooking(input: ManualBookingInput): Promise<Result<{ bookingId: string }>>;
  /** M8: sửa tên/SĐT/ghi chú khách (ghi thẳng bảng clients nhờ RLS). SĐT trùng khách khác → PHONE_TAKEN;
   * trùng khách đã xoá mềm (đang ẩn, unique vẫn tính) → PHONE_OF_DELETED_CLIENT. */
  updateClient(input: ClientUpdateInput): Promise<Result>;
  /** M8: xoá mềm khách (deleted_at). Còn lịch chưa kết thúc → CLIENT_HAS_ACTIVE_BOOKING. */
  deleteClient(id: string): Promise<Result>;
  /** BF-07: dời lịch sang giờ mới (giữ nguyên thời lượng); trùng giờ → SLOT_TAKEN; server ghi booking_events. */
  rescheduleBooking(id: string, newStartsAt: string): Promise<Result>;
  /** Gắn Expo push token của máy này vào tài khoản (token chuyển chủ nếu máy đổi người dùng). */
  registerDevice(token: string, platform: 'ios' | 'android'): Promise<Result>;
  /** Đăng xuất: gỡ token của máy này để push của tài khoản không tới máy nữa (RLS: chỉ token của mình). */
  unregisterDevice(token: string): Promise<Result>;
}

/** Phiên bản điều khoản thợ đồng ý ở bước 1/3 (lưu profiles.terms_version). */
export const TERMS_VERSION = '2026-12';

/** BF-01: giờ rảnh mặc định. */
export const DEFAULT_AVAILABILITY: AvailabilityRule[] = [1, 2, 3, 4, 5, 6].map((weekday) => ({
  weekday,
  start: '09:00',
  end: '18:00',
}));
