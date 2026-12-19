import type { CustomerBooking } from '@/data/customer-types';
import type { ReviewRating } from '@/data/customer-social-types';

/**
 * Quy tắc đánh giá phía app: CHỈ kiểm tra dữ liệu nhập và hiển thị. Ai được viết/sửa, hạn bao lâu, thợ đã trả lời
 * chưa… là việc của server (docs/28 §2.11: `review_eligible`, 7 ngày sửa, khoá khi thợ trả lời) — app đọc cờ server trả
 * (`canReview`, `canMarkShoot`, `review.canEdit`) và không tự tính cửa sổ thời gian.
 */
export const MIN_REVIEWS_FOR_SCORE = 3;
export const REVIEW_BODY_MAX = 1000;

/** Điểm trung bình chỉ hiện khi đủ ngưỡng số đánh giá (docs/25 K2 #4); dưới ngưỡng chỉ hiện số. */
export const visibleScore = (r: ReviewRating): number | null =>
  r.score !== null && r.count >= MIN_REVIEWS_FOR_SCORE ? r.score : null;

export type ReviewEntry = 'write' | 'edit' | 'mark_shoot' | null;

/** Nút review ở K8 theo cờ server: viết / sửa (khi `review.canEdit`) / "Đã chụp xong". */
export function reviewEntry(b: CustomerBooking): ReviewEntry {
  if (b.review) return b.review.canEdit ? 'edit' : null;
  if (b.canReview) return 'write';
  return b.canMarkShoot ? 'mark_shoot' : null;
}

export type ReviewCheck =
  | { ok: true; value: { rating: number; body: string } }
  | { ok: false; errors: { rating?: true; body?: true } };

/** Sao 1–5 bắt buộc; nội dung tuỳ chọn, ≤ 1000 ký tự. */
export function checkReview(input: { rating: number | null; body: string }): ReviewCheck {
  const errors: { rating?: true; body?: true } = {};
  const body = input.body.trim();
  if (!input.rating || !Number.isInteger(input.rating) || input.rating < 1 || input.rating > 5)
    errors.rating = true;
  if (body.length > REVIEW_BODY_MAX) errors.body = true;
  return errors.rating || errors.body
    ? { ok: false, errors }
    : { ok: true, value: { rating: input.rating as number, body } };
}
