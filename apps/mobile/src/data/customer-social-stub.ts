import type { CustomerSocialRepository } from './customer-social-types';

const NOT_IMPLEMENTED = {
  ok: false,
  error: 'NETWORK',
  detail: 'NOT_IMPLEMENTED',
} as const;
const stub = async () => NOT_IMPLEMENTED;

/** Lưu thợ · đánh giá · báo cáo: backend (`customer_save_*`, `customer_*_review`, `customer_report`) đang viết song song, nối sau. */
export const socialNotImplemented: CustomerSocialRepository = {
  savePhotographer: stub,
  unsavePhotographer: stub,
  listSaved: stub,
  getReviews: stub,
  getReviewContext: stub,
  submitReview: stub,
  updateReview: stub,
  markShootHappened: stub,
  report: stub,
};
