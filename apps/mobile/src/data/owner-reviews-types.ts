import type { MediaResult } from './media-result';
export type OwnerReview = { id: string; authorName: string; shootMonth: string | null; rating: number; body: string; reply: string | null; status: 'published' | 'held' | 'hidden'; createdAt: string };
export type ReviewSnapshot = { items: OwnerReview[]; average: number | null; count: number };
export type ReviewReportReason = 'fake_review' | 'harassment' | 'wrong_info' | 'spam' | 'inappropriate' | 'coerced_review';
export interface OwnerReviewsRepository { list(): Promise<MediaResult<ReviewSnapshot>>; reply(reviewId: string, reply: string): Promise<MediaResult>; report(reviewId: string, reason: ReviewReportReason, detail?: string): Promise<MediaResult> }
