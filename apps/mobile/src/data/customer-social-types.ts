import type { ReportReason } from '@shotbook/shared';
import type { CustomerResult } from './customer-types';

/**
 * Lưu thợ · đánh giá · báo cáo phía khách (docs/28 §2.10–2.11, §2.13, §5.3). Hình dạng bám sát RPC `customer_*` /
 * `public_get_reviews` (camelCase); định nghĩa cục bộ ở app cho tới khi `packages/shared` có schema tương ứng.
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
  savedAt: string;
};

export type SavedPage = { items: SavedPhotographer[]; nextCursor: string | null };

// ---------------------------------------------------------------- đánh giá (K2, K2b, K9)
export type PublicReview = {
  id: string;
  /** Tên rút gọn ("Lan P."). */
  authorName: string;
  /** Thời điểm buổi chụp (ISO). */
  shotAt: string;
  rating: number;
  body: string;
  reply: string | null;
};

export type PublicReviewsPage = {
  items: PublicReview[];
  nextCursor: string | null;
  /** `score` null khi < 3 đánh giá (docs/27). */
  rating: ReviewRating;
};

/** Vì sao khách chưa viết được: UI chỉ hiện lý do, server quyết định (BR review). */
export type ReviewIneligibleReason = 'not_completed' | 'window_closed';

export type ReviewContext = {
  bookingId: string;
  photographer: { slug: string; displayName: string };
  packageName: string;
  /** Thời điểm buổi chụp (ISO). */
  shotAt: string;
  /** Hạn viết/sửa đánh giá (ISO). */
  windowEndsAt: string;
  eligible: boolean;
  ineligibleReason: ReviewIneligibleReason | null;
  /** Đã có đánh giá: mở form ở chế độ sửa. */
  existing: { id: string; rating: number; body: string; canEdit: boolean } | null;
};

export type SubmitReviewInput = { bookingId: string; rating: number; body: string };
export type UpdateReviewInput = { reviewId: string; rating: number; body: string };

// ---------------------------------------------------------------- báo cáo (K11)
export type ReportTarget =
  | { type: 'photographer'; slug: string }
  | { type: 'review'; reviewId: string };

export type ReportInput = { target: ReportTarget; reason: ReportReason; detail: string };

export interface CustomerSocialRepository {
  /** `customer_save_photographer(p_slug)` — idempotent. NOT_FOUND / FORBIDDEN (thợ tự lưu mình). */
  savePhotographer(slug: string): Promise<CustomerResult<undefined>>;
  /** `customer_unsave_photographer(p_slug)` — idempotent. */
  unsavePhotographer(slug: string): Promise<CustomerResult<undefined>>;
  /** `customer_list_saved(p_cursor, p_limit ≤ 20)`. */
  listSaved(input?: { cursor?: string | null; limit?: number }): Promise<CustomerResult<SavedPage>>;

  /** `public_get_reviews(p_slug, p_cursor, p_limit)`. NOT_FOUND khi hồ sơ không còn. */
  getReviews(input: {
    slug: string;
    cursor?: string | null;
    limit?: number;
  }): Promise<CustomerResult<PublicReviewsPage>>;
  /** `customer_get_review_context(p_booking_id)`. */
  getReviewContext(bookingId: string): Promise<CustomerResult<ReviewContext>>;
  /** `customer_submit_review`. ALREADY_EXISTS khi đã đánh giá; INVALID_TRANSITION chưa đủ điều kiện. */
  submitReview(input: SubmitReviewInput): Promise<CustomerResult<{ reviewId: string }>>;
  /** `customer_update_review`. FORBIDDEN (`detail: 'WINDOW_CLOSED'`) khi quá hạn sửa. */
  updateReview(input: UpdateReviewInput): Promise<CustomerResult<undefined>>;
  /** `customer_mark_shoot_happened(p_booking_id)` — mở quyền viết đánh giá, không đổi `status`. */
  markShootHappened(bookingId: string): Promise<CustomerResult<{ canReview: boolean }>>;

  /** `customer_report(p_target_type, p_target, p_reason, p_detail)`. RATE_LIMITED khi gửi quá nhiều. */
  report(input: ReportInput): Promise<CustomerResult<undefined>>;
}
