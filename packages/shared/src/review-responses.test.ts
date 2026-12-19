import { describe, expect, it } from 'vitest';
import {
  customerModerationNoticesSchema,
  ownerVerificationSchema,
  publicReviewsSchema,
  reviewContextSchema,
} from './index';

describe('step F/G/I response schemas', () => {
  it('owner_get_verification accepts empty and full shapes', () => {
    expect(ownerVerificationSchema.safeParse({ ok: true }).success).toBe(true);
    expect(
      ownerVerificationSchema.safeParse({
        ok: true,
        verificationId: '6f1c2d3e-4b5a-4c7d-8e9f-0a1b2c3d4e5f',
        status: 'draft',
        verificationCode: 'ABCD2345',
        filesUploaded: { front: true, selfie: false },
      }).success,
    ).toBe(true);
    expect(ownerVerificationSchema.safeParse({ ok: true, status: 'nope' }).success).toBe(false);
  });

  it('public reviews summary hides avg below threshold (shape only)', () => {
    const r = publicReviewsSchema.parse({
      ok: true,
      items: [{ rating: 5, authorDisplay: 'Trần B.' }],
      summary: { count: 1 },
    });
    expect(r.summary?.avg).toBeUndefined();
  });

  it('review context and notices parse', () => {
    expect(reviewContextSchema.safeParse({ ok: true, eligible: false, reason: 'TOO_SOON' }).success).toBe(true);
    expect(
      customerModerationNoticesSchema.safeParse({
        ok: true,
        items: [{ actionId: 1, kind: 'suspend_customer', level: 3, createdAt: 'x', active: true, appealable: true }],
      }).success,
    ).toBe(true);
  });
});
