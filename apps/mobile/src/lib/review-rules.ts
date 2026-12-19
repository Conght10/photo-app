import type { CustomerBooking } from '@/data/customer-types';
import type { ReviewRating } from '@/data/customer-social-types';

/** Quy tắc đánh giá phía app (chỉ để hiển thị; server quyết định cuối cùng). Hạn 30 ngày là giả định chờ docs/27. */
export const MIN_REVIEWS_FOR_SCORE = 3;
export const REVIEW_WINDOW_DAYS = 30;
export const REVIEW_BODY_MAX = 1000;
const DAY_MS = 86_400_000;

/** Điểm trung bình chỉ hiện khi đủ ngưỡng số đánh giá (docs/25 K2 #4); dưới ngưỡng chỉ hiện số. */
export const visibleScore = (r: ReviewRating): number | null =>
  r.score !== null && r.count >= MIN_REVIEWS_FOR_SCORE ? r.score : null;

export const reviewWindowEndsAt = (endsAtIso: string): number =>
  Date.parse(endsAtIso) + REVIEW_WINDOW_DAYS * DAY_MS;

/** Lịch đã xác nhận, buổi chụp đã qua giờ kết thúc, khách chưa bấm "Đã chụp xong". */
export const canMarkShoot = (b: CustomerBooking, now: Date): boolean =>
  b.status === 'confirmed' &&
  !b.shootMarkedAt &&
  !b.canReview &&
  Date.parse(b.endsAt) <= now.getTime() &&
  now.getTime() <= reviewWindowEndsAt(b.endsAt);

export type ReviewEntry = 'write' | 'edit' | 'mark_shoot' | null;

/** Nút review ở K8: viết / sửa / "Đã chụp xong". Không hiện khi lịch chưa tới điều kiện hoặc quá hạn. */
export function reviewEntry(b: CustomerBooking, now: Date): ReviewEntry {
  const inWindow = now.getTime() <= reviewWindowEndsAt(b.endsAt);
  if (b.reviewed) return inWindow && (b.status === 'completed' || b.canReview) ? 'edit' : null;
  if (b.canReview && inWindow) return 'write';
  return canMarkShoot(b, now) ? 'mark_shoot' : null;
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

/** "Trần Thu Lan" → "Lan T." (tên + chữ cái đầu họ); một từ giữ nguyên. */
export function shortAuthorName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '';
  const last = parts[parts.length - 1] ?? '';
  const first = parts[0] ?? '';
  return parts.length === 1 ? last : `${last} ${first.charAt(0).toLocaleUpperCase('vi-VN')}.`;
}
