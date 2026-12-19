import { failure } from './media-result';
import type { OwnerReview, OwnerReviewsRepository, ReviewReportReason, ReviewSnapshot } from './owner-reviews-types';
export const canEditReviewReply = (review: OwnerReview): boolean => review.status === 'published' && !review.reply;
export const initialOwnerReviews = (): ReviewSnapshot => ({ count: 0, average: null, items: [] });
const allowedReasons: readonly ReviewReportReason[] = ['fake_review','harassment','wrong_info','spam','inappropriate','coerced_review'];
export function createMockOwnerReviewsRepository(initial: ReviewSnapshot = initialOwnerReviews()) {
 let value = { ...initial, items: initial.items.map((item) => ({ ...item })) }; const reported = new Set<string>();
 const repo: OwnerReviewsRepository = {
  list: async () => ({ ok: true, value: { ...value, items: value.items.map((item) => ({ ...item })) } }),
  reply: async (id, reply) => { const row = value.items.find((item) => item.id === id); if (!row) return failure('NOT_FOUND'); if (!canEditReviewReply(row)) return failure('ALREADY_EXISTS'); if (!reply.trim() || reply.length > 500) return failure('VALIDATION'); value = { ...value, items: value.items.map((item) => item.id === id ? { ...item, reply: reply.trim() } : item) }; return { ok: true, value: undefined }; },
  report: async (id, reason) => { if (!allowedReasons.includes(reason)) return failure('VALIDATION'); if (!value.items.some((item) => item.id === id)) return failure('NOT_FOUND'); if (reported.has(id)) return failure('ALREADY_EXISTS'); reported.add(id); return { ok: true, value: undefined }; },
 };
 return { repo, reset: (next: ReviewSnapshot = initialOwnerReviews()) => { value = { ...next, items: next.items.map((item) => ({ ...item })) }; reported.clear(); } };
}
