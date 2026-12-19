import { describe, expect, it } from 'vitest';
import {
  adminReportsListSchema,
  adminVerificationsListSchema,
  ownerReplyReviewResultSchema,
  ownerReviewRowSchema,
  publicReviewsSchema,
} from './index';

const U = '6f1c2d3e-4b5a-4c7d-8e9f-0a1b2c3d4e5f';

describe('admin_list_reports', () => {
  it('chấp nhận mục tối thiểu (khoá null bị strip) và nextCursor null', () => {
    const r = adminReportsListSchema.parse({
      ok: true,
      items: [
        { reportId: U, targetType: 'profile', reason: 'impersonation', status: 'open', createdAt: '2026-12-19T00:00:00Z', openCountSameTarget: 2 },
      ],
      nextCursor: null,
    });
    expect(r.items[0]?.severity).toBeUndefined();
  });
  it('từ chối loại đối tượng/trạng thái lạ', () => {
    const bad = { reportId: U, targetType: 'chat', reason: 'x', status: 'open', createdAt: 'x', openCountSameTarget: 1 };
    expect(adminReportsListSchema.safeParse({ ok: true, items: [bad] }).success).toBe(false);
    expect(adminReportsListSchema.safeParse({ ok: true, items: [{ ...bad, targetType: 'media', status: 'weird' }] }).success).toBe(false);
  });
});

describe('admin_list_verifications', () => {
  it('chấp nhận mục đầy đủ và tối thiểu', () => {
    const base = { verificationId: U, ownerId: U, displayName: 'An', status: 'pending', transferClaimed: false };
    expect(adminVerificationsListSchema.safeParse({ ok: true, items: [base], nextCursor: 20 }).success).toBe(true);
    expect(
      adminVerificationsListSchema.safeParse({
        ok: true,
        items: [{ ...base, method: 'manual_id', submittedAt: 'x', recheckDeadline: 'y', declaredName: 'AN' }],
      }).success,
    ).toBe(true);
    expect(adminVerificationsListSchema.safeParse({ ok: true, items: [{ ...base, status: 'draft?' }] }).success).toBe(false);
  });
});

describe('owner reviews (đọc RLS + owner_reply_review)', () => {
  it('hàng reviews của thợ có null cho cột trống, không có customer_id', () => {
    const row = {
      id: U, booking_id: U, rating: 4, body: null, author_display: 'Lan P.', status: 'published',
      hidden_reason_code: null, edited_at: null, owner_reply: null, owner_replied_at: null, created_at: '2026-12-19T00:00:00Z',
    };
    expect(ownerReviewRowSchema.safeParse(row).success).toBe(true);
    expect(ownerReviewRowSchema.safeParse({ ...row, rating: 6 }).success).toBe(false);
  });
  it('owner_reply_review trả { ok: true }', () => {
    expect(ownerReplyReviewResultSchema.safeParse({ ok: true }).success).toBe(true);
  });
});

describe('public_get_reviews: trang sau trả null', () => {
  it('nextCursor/summary null (RPC không strip) vẫn hợp lệ', () => {
    expect(publicReviewsSchema.safeParse({ ok: true, items: [], nextCursor: null, summary: null }).success).toBe(true);
  });
});
