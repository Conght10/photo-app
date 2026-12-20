import { describe, expect, it } from 'vitest';
import { customerDeletionPreviewSchema, customerExportSchema } from './index';

const U = '6f1c2d3e-4b5a-4c7d-8e9f-0a1b2c3d4e5f';

describe('customer lifecycle response schemas', () => {
  it('parses deletion preview', () => {
    const r = customerDeletionPreviewSchema.parse({
      ok: true,
      upcoming: { awaitingDeposit: 2, pendingConfirmation: 1, confirmed: 0 },
      reviewCount: 1,
      savedCount: 1,
      blockedByActiveBookings: false,
      isOwner: false,
    });
    expect(r.upcoming.awaitingDeposit).toBe(2);
    expect(customerDeletionPreviewSchema.safeParse({ ok: true }).success).toBe(false);
  });

  it('parses export with stripped null keys', () => {
    const r = customerExportSchema.parse({
      ok: true,
      exportedAt: '2026-12-20T00:00:00Z',
      truncated: false,
      data: {
        profile: {
          displayName: 'A',
          termsVersion: 'v1',
          acceptedTermsAt: '2026-12-01T00:00:00Z',
          createdAt: '2026-12-01T00:00:00Z',
          notifyShootReminders: true,
          notifyReviewPrompts: true,
        },
        bookings: [
          {
            id: U, status: 'completed', packageName: 'G', startsAt: 'x', endsAt: 'y', totalVnd: 1, depositVnd: 0,
            createdAt: 'z', photographer: { slug: 's', displayName: 'S' },
          },
        ],
        reviews: [],
        saved: [],
      },
    });
    expect(r.data.bookings[0]?.location).toBeUndefined();
  });
});
