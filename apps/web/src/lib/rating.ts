import { RATING_MIN_COUNT } from '@shotbook/shared';

/** "4,9" — một chữ số thập phân, dấu phẩy (docs/20 §2.33). */
export const formatRatingScore = (score: number): string => score.toFixed(1).replace('.', ',');

export type RatingView = { avg: string; count: number } | { avg: null; count: number } | null;

/**
 * docs/20 §3.9, BR-67: điểm trung bình chỉ hiện khi đủ RATING_MIN_COUNT đánh giá, dù server có trả `avg` hay không;
 * dưới ngưỡng chỉ hiện số lượng; chưa có đánh giá → null (hiện "Chưa có đánh giá").
 */
export function ratingView(rating: { count: number; avg?: number | undefined } | undefined): RatingView {
  if (!rating || rating.count <= 0) return null;
  if (rating.count >= RATING_MIN_COUNT && rating.avg !== undefined) {
    return { avg: formatRatingScore(rating.avg), count: rating.count };
  }
  return { avg: null, count: rating.count };
}

/** "2026-11" → "11/2026"; chuỗi lạ → null. */
export function formatShootMonth(ym: string | undefined): string | null {
  const m = /^(\d{4})-(\d{2})$/.exec(ym ?? '');
  return m ? `${m[2]}/${m[1]}` : null;
}
