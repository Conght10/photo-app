import { verificationViewOf } from './verification-view';
import { createMockVerificationRepository } from './verification-mock';
import { createMockOwnerReviewsRepository, canEditReviewReply } from './owner-reviews-mock';
import type { OwnerReview } from './owner-reviews-types';
const asset = { uri: 'file:///x.jpg', width: 10, height: 10 };
describe('verification status mapping', () => {
 it('maps all backend statuses to screen states and actions', () => {
  expect(verificationViewOf('not_started')).toEqual({ state: 'unstarted', action: true });
  expect(verificationViewOf('draft')).toEqual({ state: 'draft', action: true });
  expect(verificationViewOf('pending')).toEqual({ state: 'pending', action: false });
  expect(verificationViewOf('approved')).toEqual({ state: 'verified', action: false });
  expect(verificationViewOf('rejected')).toEqual({ state: 'resubmit', action: true });
  expect(verificationViewOf('needs_recheck')).toEqual({ state: 'resubmit', action: true });
  expect(verificationViewOf('revoked')).toEqual({ state: 'resubmit', action: true });
  expect(verificationViewOf('expired')).toEqual({ state: 'expired', action: true });
 });
 it('mock workflow accepts photos before submit and records transfer claim', async () => {
  const { repo } = createMockVerificationRepository(); const started = await repo.start(); expect(started.ok).toBe(true); if (!started.ok) return;
  const id = started.value.id; if (!id) throw new Error('Expected verification id');
  await repo.uploadDocument(id, 'doc_front', asset); await repo.uploadDocument(id, 'selfie', asset);
  expect((await repo.submit(id, 'Sample Name')).ok).toBe(true); expect((await repo.markTransfer(id)).ok).toBe(true);
  const current = await repo.get(); expect(current.ok && current.value.transferClaimed).toBe(true);
 });
});
describe('review reply edit window', () => {
 it('allows a published unanswered review once and closes after reply', async () => {
  const seed = { count: 2, average: null, items: [ { id: 'r1', authorName: 'Guest', shootMonth: '2026-01', rating: 4, body: 'Review', reply: null, status: 'published', createdAt: '2026-01-02T00:00:00Z' }, { id: 'r2', authorName: 'Guest', shootMonth: '2026-01', rating: 4, body: 'Review', reply: 'Reply', status: 'published', createdAt: '2026-01-02T00:00:00Z' } ] as OwnerReview[] }; const unanswered = seed.items[0]; const answered = seed.items[1];
  expect(unanswered && canEditReviewReply(unanswered)).toBe(true); expect(answered && canEditReviewReply(answered)).toBe(false);
  const { repo } = createMockOwnerReviewsRepository(seed); expect((await repo.reply('r1', 'Thank you')).ok).toBe(true); expect((await repo.reply('r1', 'Edit')).ok).toBe(false);
 });
});
