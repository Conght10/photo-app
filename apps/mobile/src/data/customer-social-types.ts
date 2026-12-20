import type { ReportReason } from '@shotbook/shared';
import type { CustomerResult } from './customer-types';

/**
 * Lưu thợ · đánh giá · báo cáo phía khách (docs/28 §2.10–2.11, §2.13, §5.3). Hình dạng bám sát RPC `customer_*` /
 * `public_get_reviews` (camelCase). Quyền viết/sửa đánh giá do server quyết (app không tính cửa sổ thời gian).
 */

export type ReviewRating = { score: number | null; count: number };

// ---------------------------------------------------------------- lưu thợ (K2 tim, K6)
export type SavedPhotographer = {
  slug: string;
  displayName: string;
  avatarUrl: string | null;
  coverUrl: string | null;
  verified: boolean;
  categoryName: string | null;
  areaName: string | null;
  /** Giá gói rẻ nhất đang nhận (đồng); null = chưa có gói. */
  fromPriceVnd: number | null;
  rating: ReviewRating;
};

export type SavedPage = { items: SavedPhotographer[]; nextCursor: string | null };

// ---------------------------------------------------------------- đánh giá (K2, K2b, K9)
export type PublicReview = {
  /** Id đánh giá (uuid mờ) để báo cáo; null chỉ khi API web cũ chưa trả. */
  id: string | null;
  /** Tên hiển thị do server chốt lúc viết (`author_display`, vd. "Lan P."). App không tự rút gọn. */
  authorDisplay: string;
  /** Tháng chụp `YYYY-MM` (server); null nếu không có. */
  shootMonth: string | null;
  rating: number;
  body: string;
  reply: string | null;
};

export type PublicReviewsPage = {
  items: PublicReview[];
  nextCursor: string | null;
  /** `score` chỉ có khi server trả `avg` (count >= 3, BR-67). */
  rating: ReviewRating;
};

/** Vì sao khách chưa viết được (docs/28 §2.11): server quyết định, app chỉ ánh xạ ra câu tiếng Việt. */
export const REVIEW_INELIGIBLE_REASONS = [
  'NOT_COMPLETED',
  'NOT_APP_BOOKING',
  'SELF_REVIEW',
  'NOT_CONFIRMED',
  'WINDOW_CLOSED',
  'ALREADY_REVIEWED',
  'ACCOUNT_INACTIVE',
  'RECENT_REVIEW',
] as const;
export type ReviewIneligibleReason = (typeof REVIEW_INELIGIBLE_REASONS)[number];

/** Mã lạ từ server (thêm sau này) → null; UI dùng câu chung. */
export const asIneligibleReason = (v: string | undefined | null): ReviewIneligibleReason | null =>
  REVIEW_INELIGIBLE_REASONS.find((r) => r === v) ?? null;

/** `customer_get_review_context` + thông tin lịch (từ `customer_get_booking`) để dựng tiêu đề K9. */
export type ReviewContext = {
  bookingId: string;
  photographer: { slug: string; displayName: string };
  packageName: string;
  /** Giờ bắt đầu buổi chụp (ISO). */
  shotAt: string;
  eligible: boolean;
  reason: ReviewIneligibleReason | null;
  /** Hạn viết (ISO) khi `eligible`. */
  deadline: string | null;
  /** Đã có đánh giá: form ở chế độ sửa; `canEdit` (7 ngày + thợ chưa trả lời) do server quyết. */
  existing: {
    id: string;
    rating: number;
    body: string;
    status: 'published' | 'held' | 'hidden';
    editableUntil: string;
    canEdit: boolean;
    ownerReplied: boolean;
  } | null;
};

export type SubmitReviewInput = { bookingId: string; rating: number; body: string };
export type UpdateReviewInput = { reviewId: string; rating: number; body: string };

// ---------------------------------------------------------------- báo cáo (K11)
export type ReportTarget =
  | { type: 'photographer'; slug: string }
  | { type: 'review'; reviewId: string }
  | { type: 'media'; mediaId: string };

/**
 * Lý do báo cáo một ảnh mẫu (docs/25 K11). `image_rights` cố ý không có: nó cần liên hệ + căn cứ
 * (`p_contact`/`p_claim_basis`) mà `customer_report` không nhận — khiếu nại bản quyền đi qua `/legal/takedown`.
 */
export const MEDIA_REPORT_REASONS = ['stolen_photo', 'inappropriate', 'other'] as const;
export type MediaReportReason = (typeof MEDIA_REPORT_REASONS)[number];

/** Lý do báo cáo một đánh giá (`customer_report` kiểu `review`, docs/28 §2.13). */
export const REVIEW_REPORT_REASONS = [
  'fake_review',
  'harassment',
  'wrong_info',
  'spam',
  'inappropriate',
  'coerced_review',
  'other',
] as const;
export type ReviewReportReason = (typeof REVIEW_REPORT_REASONS)[number];

export type ReportInput =
  | { target: { type: 'photographer'; slug: string }; reason: ReportReason; detail: string }
  | { target: { type: 'review'; reviewId: string }; reason: ReviewReportReason; detail: string }
  | { target: { type: 'media'; mediaId: string }; reason: MediaReportReason; detail: string };

export interface CustomerSocialRepository {
  /** `customer_save_photographer(p_slug)` — idempotent. NOT_FOUND / FORBIDDEN (thợ tự lưu mình). */
  savePhotographer(slug: string): Promise<CustomerResult<undefined>>;
  /** `customer_unsave_photographer(p_slug)` — idempotent. */
  unsavePhotographer(slug: string): Promise<CustomerResult<undefined>>;
  /** `customer_list_saved(p_cursor, p_limit ≤ 20)`. */
  listSaved(input?: { cursor?: string | null; limit?: number }): Promise<CustomerResult<SavedPage>>;

  /** `customer_get_reviews` (có phiên) hoặc API web `GET /api/public/profile/:slug/reviews` (guest). NOT_FOUND khi hồ sơ không còn. */
  getReviews(input: {
    slug: string;
    cursor?: string | null;
    limit?: number;
  }): Promise<CustomerResult<PublicReviewsPage>>;
  /** `customer_get_review_context(p_booking_id)`. */
  getReviewContext(bookingId: string): Promise<CustomerResult<ReviewContext>>;
  /** `customer_submit_review`. NOT_ELIGIBLE (`codes`), WINDOW_CLOSED, ALREADY_EXISTS, FORBIDDEN (tài khoản bị hạn chế). */
  submitReview(input: SubmitReviewInput): Promise<CustomerResult<{ reviewId: string }>>;
  /** `customer_update_review`. WINDOW_CLOSED khi quá 7 ngày / thợ đã trả lời / bị ẩn. */
  updateReview(input: UpdateReviewInput): Promise<CustomerResult<undefined>>;
  /** `customer_mark_shoot_happened(p_booking_id)` — mở quyền viết đánh giá, không đổi `status`. TOO_SOON (`retryAfterSec`), WINDOW_CLOSED. */
  markShootHappened(bookingId: string): Promise<CustomerResult<{ reviewDeadline: string }>>;

  /** `customer_report(p_target_type, p_slug, p_target_id, p_reason, p_detail)`. RATE_LIMITED; ALREADY_EXISTS khi đã báo. */
  report(input: ReportInput): Promise<CustomerResult<undefined>>;
}
