import type {
  BookingStatus,
  HoldLimitScope,
  LocalDate,
  PackageIncludes,
  SlotsByDate,
  TrustLevel,
} from '@shotbook/shared';
import type { CustomerDiscoveryRepository } from './customer-discovery-types';
import type { CustomerSocialRepository } from './customer-social-types';

// Một nguồn duy nhất ở packages/shared (constants.ts, errors.ts); re-export cho UI hiện có.
export type { HoldLimitScope, TrustLevel };

/**
 * Hợp đồng dữ liệu phía khách (docs/28 §5.2, §5.3, §12.2). Hình dạng bám sát kết quả RPC `customer_*` /
 * `public_get_*` (camelCase), để bản Supabase chỉ việc ánh xạ. Không có tiền float: mọi số tiền là đồng (số nguyên).
 */

/** Mã lỗi (docs/28 §5.1, §12.8) + NETWORK cho mất mạng ở client. */
export type CustomerError =
  | 'ACCOUNT_REQUIRED'
  | 'FORBIDDEN'
  | 'VALIDATION'
  | 'NOT_FOUND'
  | 'SLOT_TAKEN'
  | 'TOO_SOON'
  | 'TOO_FAR'
  | 'HOLD_LIMIT'
  | 'INVALID_TRANSITION'
  | 'RATE_LIMITED'
  | 'ALREADY_EXISTS'
  /** Đánh giá (docs/28 §5.3): quá hạn viết/sửa; chưa đủ điều kiện (kèm `codes`); quá 200 thợ đã lưu. */
  | 'WINDOW_CLOSED'
  | 'NOT_ELIGIBLE'
  | 'LIMIT_REACHED'
  /** Xoá tài khoản / xuất dữ liệu (docs/28 §5.3): cần xác thực lại ≤ 10 phút; còn lịch đã xác nhận chưa diễn ra. */
  | 'REAUTH_REQUIRED'
  | 'ACTIVE_BOOKINGS'
  /** Phần Supabase của Khám phá/xoá/xuất chưa nối (P6c). */
  | 'NOT_IMPLEMENTED'
  | 'NETWORK';

export type CustomerFailure = {
  error: CustomerError;
  /** `PHONE_REQUIRED` (VALIDATION), `PHONE_IN_USE` (ALREADY_EXISTS), `FEATURE_DISABLED` (FORBIDDEN)… */
  detail?: string;
  /** Chỉ với HOLD_LIMIT. */
  scope?: HoldLimitScope;
  /** Chỉ với HOLD_LIMIT khi lịch chờ là của chính tài khoản. */
  existingBookingId?: string;
  /** Chỉ với RATE_LIMITED. */
  retryAfterSec?: number;
  /** Chỉ với NOT_ELIGIBLE: mã lý do server (`ReviewIneligibleReason`). */
  codes?: string[];
};

export type CustomerResult<T> = { ok: true; value: T } | ({ ok: false } & CustomerFailure);

// ---------------------------------------------------------------- hồ sơ khách
/** Bậc tin cậy (D21, BR-75..78): server quyết định cuối cùng; app chỉ hiển thị. */
export type CustomerTrust = {
  level: TrustLevel;
  completedCount: number;
  distinctOwners: number;
  nextLevel?: TrustLevel;
  progress?: { completed: number; distinctOwners: number; accountDays: number };
};

export type CustomerMe = {
  id: string;
  displayName: string;
  /** E.164; null = chưa nhập (bắt buộc trước lần giữ lịch đầu, D17). */
  phone: string | null;
  email: string | null;
  isOwner: boolean;
  pendingDeletion: boolean;
  notifyShootReminders: boolean;
  notifyReviewPrompts: boolean;
  trust: CustomerTrust;
};

export type EnsureProfileInput = {
  displayName: string;
  phone: string | null;
  termsVersion: string;
  deviceHash?: string;
};

/** Sửa trực tiếp `customer_profiles` (column grant, không có RPC riêng — docs/28 §5.3). */
export type ProfilePatch = Partial<
  Pick<CustomerMe, 'displayName' | 'phone' | 'notifyShootReminders' | 'notifyReviewPrompts'>
>;

// ---------------------------------------------------------------- trang thợ (public_get_profile)
export type PublicPackage = {
  id: string;
  name: string;
  description: string | null;
  priceVnd: number;
  durationMin: number;
  depositPercent: number;
  depositVnd: number;
  includes: PackageIncludes;
  /**
   * Gói duyệt tay (BR-80): thợ xác nhận trước khi khách chuyển cọc. Chỉ có nghĩa khi `depositVnd > 0`;
   * vắng = không duyệt tay (server/web cũ chưa trả khoá này).
   */
  requiresApproval?: boolean;
};

export type PhotographerPage = {
  slug: string;
  displayName: string;
  tagline: string | null;
  bio: string | null;
  yearsExperience: number | null;
  verified: boolean;
  timezone: string;
  cancelPolicy: string | null;
  /** `null` = chưa biết (khách chưa đăng nhập đọc qua API web): UI không hiện nhãn, không đoán mặc định. */
  minNoticeHours: number | null;
  holdHours: number | null;
  regions: { id: number; name: string; isPrimary: boolean }[];
  styles: { slug: string; name: string }[];
  categories: { id: number; name: string }[];
  /** `score` null khi < 3 đánh giá (docs/25 K2 #4). Phía khách chưa có đánh giá thật nên mặc định 0. */
  rating: { score: number | null; count: number };
  coverUrl: string | null;
  avatarUrl: string | null;
  sampleCount: number;
  packages: PublicPackage[];
  /** Trang của chính người đang xem (thợ xem như khách): ẩn PriceBar, `FORBIDDEN` khi đặt. */
  isSelf: boolean;
  /** Khách đang đăng nhập đã lưu thợ này. Vắng = chưa biết/chưa đăng nhập → coi như chưa lưu. */
  saved?: boolean;
};

export type SlotsQuery = {
  slug: string;
  packageId: string;
  from: LocalDate;
  /** Bao gồm ngày này; tối đa 31 ngày (MAX_RANGE_DAYS). */
  to: LocalDate;
};

export type SlotsResult = {
  timeZone: string;
  /** Giờ bắt đầu (ISO UTC) theo ngày; ngày không có giờ = [] hoặc vắng. */
  slots: SlotsByDate;
  /** Ngày thợ nghỉ (không có giờ rảnh / time_off) — để dải ngày ghi "Nghỉ" thay vì "Kín". */
  /** `null` = không rõ (đường API web không phân biệt nghỉ/kín): dải ngày ghi "Kín". */
  daysOff: LocalDate[] | null;
};

// ---------------------------------------------------------------- đặt lịch
export type BookingContact = { name?: string; phone?: string; zalo?: string };

export type CreateBookingInput = {
  slug: string;
  packageId: string;
  /** ISO UTC. */
  startsAt: string;
  contact: BookingContact;
  location: string;
  note: string;
  privacyVersion: string;
  /** Sinh một lần cho mỗi lần nhấn "Giữ lịch"; gửi lại cùng giá trị khi mất mạng (chống giữ trùng). */
  clientRequestId: string;
  entry?: 'discovery' | 'saved' | 'deep_link';
};

export type CreateBookingResult = {
  bookingId: string;
  /** `awaiting_deposit` | `pending_confirmation` (cọc 0% hoặc bậc Mới/Hạn chế, BR-75). */
  status: BookingStatus;
  /** null khi `pending_confirmation` (không có hạn giữ). */
  holdExpiresAt: string | null;
  serverNow: string;
};

export type BookingPayment = {
  payment: { bankBin: string; accountNo: string; accountName: string };
  depositVnd: number;
  /** Nội dung chuyển khoản (SB…). */
  depositCode: string;
  holdExpiresAt: string;
  serverNow: string;
  clientClaimedPaid: boolean;
};

export type CustomerBookingScope = 'upcoming' | 'past';

export type CustomerBookingListItem = {
  bookingId: string;
  status: BookingStatus;
  packageName: string;
  startsAt: string;
  endsAt: string;
  photographer: { slug: string; displayName: string; avatarUrl: string | null };
  totalVnd: number;
  depositVnd: number;
  clientClaimedPaid: boolean;
  claimedPaidAt: string | null;
  holdExpiresAt: string | null;
  canReview: boolean;
  reviewed: boolean;
};

export type CustomerBookingPage = { items: CustomerBookingListItem[]; nextCursor: string | null };

/** Sự kiện lịch sử ngôi khách (docs/25 K8 #6) — không lộ `actor` hay ghi chú nội bộ. */
export type CustomerBookingEvent = {
  at: string;
  kind:
    'held' | 'claimed_paid' | 'confirmed' | 'rescheduled' | 'cancelled' | 'completed' | 'expired';
  /** Chỉ `rescheduled`. */
  fromStartsAt?: string;
  toStartsAt?: string;
};

export type CustomerBooking = {
  bookingId: string;
  status: BookingStatus;
  serverNow: string;
  clientClaimedPaid: boolean;
  claimedPaidAt: string | null;
  totalVnd: number;
  depositVnd: number;
  remainingVnd: number;
  /** Chỉ khi `awaiting_deposit` còn hạn giữ. */
  depositCode: string | null;
  startsAt: string;
  endsAt: string;
  packageName: string;
  includes: PackageIncludes;
  location: string | null;
  note: string | null;
  cancelPolicy: string | null;
  holdExpiresAt: string | null;
  /** `phone` vắng khi lịch hết hiệu lực / quá 30 ngày (D10). */
  photographer: { slug: string; displayName: string; phone?: string };
  refundSummary?: { kind: 'full' | 'partial' | 'none'; amountVnd: number };
  events: CustomerBookingEvent[];
  canReview: boolean;
  reviewed: boolean;
  /** Server cho phép bấm "Đã chụp xong" (`customer_get_booking.canMarkShoot`). */
  canMarkShoot: boolean;
  /** Đánh giá của khách cho lịch này; `canEdit` do server quyết (7 ngày, thợ chưa trả lời). */
  review: BookingReview | null;
  /**
   * Vì sao lịch `pending_confirmation` chờ thợ duyệt: bậc Mới/Hạn chế (BR-75) hay gói duyệt tay (BR-80).
   * Vắng/null = coi như bậc (chữ cũ). docs/28 chưa có khoá này — xem báo cáo P6.
   */
  approvalKind?: 'trust_tier' | 'package' | null;
};

export type BookingReview = {
  rating: number;
  body: string | null;
  status: 'published' | 'held' | 'hidden';
  editableUntil: string;
  ownerReplied: boolean;
  canEdit: boolean;
};

// ---------------------------------------------------------------- repository
export interface CustomerRepository extends CustomerSocialRepository, CustomerDiscoveryRepository {
  /** `customer_ensure_profile` — idempotent; không ghi đè tên đã có. */
  ensureProfile(input: EnsureProfileInput): Promise<CustomerResult<CustomerMe>>;
  /** `customer_get_me` — ACCOUNT_REQUIRED nếu chưa có hồ sơ khách. */
  getMe(): Promise<CustomerResult<CustomerMe>>;
  /** Sửa trực tiếp `customer_profiles` (tên, SĐT, 2 công tắc thông báo). */
  updateProfile(patch: ProfilePatch): Promise<CustomerResult<CustomerMe>>;

  /** `public_get_profile(p_slug)`. NOT_FOUND khi hồ sơ khoá/xoá/không có. */
  getPhotographerPage(slug: string): Promise<CustomerResult<PhotographerPage>>;
  /** `public_get_busy` + `shared/slots` (BR-02), tính ở client như web. */
  getSlots(query: SlotsQuery): Promise<CustomerResult<SlotsResult>>;

  /** `customer_create_booking(…, p_client_request_id)`. */
  createBooking(input: CreateBookingInput): Promise<CustomerResult<CreateBookingResult>>;
  /** `customer_get_booking_payment`. NOT_FOUND / INVALID_TRANSITION (hết hạn). */
  getBookingPayment(bookingId: string): Promise<CustomerResult<BookingPayment>>;
  /** `customer_claim_paid` — không đổi `status`. */
  claimPaid(bookingId: string): Promise<CustomerResult<{ holdExpiresAt: string | null }>>;
  /** `customer_list_bookings(p_scope, p_cursor, p_limit ≤ 20)`. */
  listBookings(input: {
    scope: CustomerBookingScope;
    cursor?: string | null;
    limit?: number;
  }): Promise<CustomerResult<CustomerBookingPage>>;
  /** `customer_get_booking`. */
  getBooking(bookingId: string): Promise<CustomerResult<CustomerBooking>>;

  /** `customer_register_device(p_token, p_platform)`. */
  registerDevice(token: string, platform: 'ios' | 'android'): Promise<CustomerResult<undefined>>;
  /** `customer_unregister_device(p_token)`. */
  unregisterDevice(token: string): Promise<CustomerResult<undefined>>;
}
