import { failureOf, mapBooking, mapListPage, mapMe, parseRpcResult } from './customer-mappers';
import {
  customerGetBookingResultSchema,
  customerGetMeResultSchema,
  customerListBookingsResultSchema,
  customerCreateBookingResultSchema,
} from '@shotbook/shared';

const ID = '11111111-1111-4111-8111-111111111111';
const NOW = '2026-12-19T10:00:00.000Z';

describe('failureOf / error envelopes', () => {
  it('maps known codes and keeps extras', () => {
    expect(
      failureOf({ ok: false, error: 'HOLD_LIMIT', scope: 'per_owner', existingBookingId: ID }),
    ).toEqual({ ok: false, error: 'HOLD_LIMIT', scope: 'per_owner', existingBookingId: ID });
    expect(failureOf({ ok: false, error: 'VALIDATION', detail: 'PHONE_REQUIRED' })).toEqual({
      ok: false,
      error: 'VALIDATION',
      detail: 'PHONE_REQUIRED',
    });
    expect(failureOf({ ok: false, error: 'RATE_LIMITED', retryAfterSec: 42 })).toEqual({
      ok: false,
      error: 'RATE_LIMITED',
      retryAfterSec: 42,
    });
  });
  it('unknown code or malformed envelope → NETWORK', () => {
    expect(failureOf({ ok: false, error: 'INTERNAL' })).toEqual({ ok: false, error: 'NETWORK' });
    expect(failureOf({ ok: false, error: 'HOLD_LIMIT', scope: 'bogus' })).toEqual({
      ok: false,
      error: 'NETWORK',
    });
    expect(failureOf(null)).toEqual({ ok: false, error: 'NETWORK' });
  });
});

describe('parseRpcResult', () => {
  it('returns business failures before schema parsing', () => {
    const r = parseRpcResult(
      { ok: false, error: 'ACCOUNT_REQUIRED' },
      customerCreateBookingResultSchema,
      () => 1,
    );
    expect(r).toEqual({ ok: false, error: 'ACCOUNT_REQUIRED' });
  });
  it('wrong shape on success → NETWORK', () => {
    expect(parseRpcResult({ ok: true }, customerCreateBookingResultSchema, () => 1)).toEqual({
      ok: false,
      error: 'NETWORK',
    });
    expect(parseRpcResult('x', customerCreateBookingResultSchema, () => 1).ok).toBe(false);
  });
  it('maps a create result; absent holdExpiresAt becomes null at the repository', () => {
    const r = parseRpcResult(
      { ok: true, bookingId: ID, status: 'pending_confirmation', serverNow: NOW },
      customerCreateBookingResultSchema,
      (v) => v.holdExpiresAt ?? null,
    );
    expect(r).toEqual({ ok: true, value: null });
  });
});

describe('mapMe', () => {
  it('adds email from the session and copies trust progress', () => {
    const rpc = customerGetMeResultSchema.parse({
      ok: true,
      id: ID,
      displayName: 'Lan',
      phone: '+84901234567',
      isOwner: false,
      pendingDeletion: false,
      notifyShootReminders: true,
      notifyReviewPrompts: false,
      termsVersion: 'terms-2026-12',
      trust: {
        level: 'new',
        completedCount: 0,
        distinctOwners: 0,
        nextLevel: 'trusted',
        progress: { completed: 0, distinctOwners: 0, accountDays: 2 },
      },
    });
    expect(mapMe(rpc, 'lan@example.com')).toEqual({
      id: ID,
      displayName: 'Lan',
      phone: '+84901234567',
      email: 'lan@example.com',
      isOwner: false,
      pendingDeletion: false,
      notifyShootReminders: true,
      notifyReviewPrompts: false,
      trust: {
        level: 'new',
        completedCount: 0,
        distinctOwners: 0,
        nextLevel: 'trusted',
        progress: { completed: 0, distinctOwners: 0, accountDays: 2 },
      },
    });
  });
});

describe('mapListPage', () => {
  it('renames avatar, encodes the cursor as a string', () => {
    const rpc = customerListBookingsResultSchema.parse({
      ok: true,
      items: [
        {
          bookingId: ID,
          status: 'confirmed',
          packageName: 'Chân dung',
          startsAt: NOW,
          endsAt: NOW,
          photographer: { slug: 'minh-anh', displayName: 'Minh Anh', avatar: null },
          totalVnd: 1_500_000,
          depositVnd: 450_000,
          clientClaimedPaid: true,
          claimedPaidAt: '2026-12-19T09:45:00Z',
          holdExpiresAt: NOW,
          canReview: false,
          reviewed: false,
        },
      ],
      nextCursor: { startsAt: NOW, id: ID },
    });
    const page = mapListPage(rpc);
    expect(page.items[0]?.photographer).toEqual({
      slug: 'minh-anh',
      displayName: 'Minh Anh',
      avatarUrl: null,
    });
    expect(page.items[0]?.holdExpiresAt).toBe(NOW);
    expect(page.items[0]?.claimedPaidAt).toBe('2026-12-19T09:45:00Z');
    expect(JSON.parse(page.nextCursor ?? 'null')).toEqual({ startsAt: NOW, id: ID });
  });
  it('last page has no cursor', () => {
    const page = mapListPage(
      customerListBookingsResultSchema.parse({ ok: true, items: [], nextCursor: null }),
    );
    expect(page).toEqual({ items: [], nextCursor: null });
  });
});

describe('mapBooking', () => {
  const detail = {
    ok: true,
    booking: {
      bookingId: ID,
      status: 'awaiting_deposit',
      serverNow: NOW,
      clientClaimedPaid: true,
      claimedPaidAt: '2026-12-19T09:45:00Z',
      totalVnd: 1_500_000,
      depositVnd: 450_000,
      remainingVnd: 1_050_000,
      depositCode: 'SBK7M2Q9',
      canMarkShoot: false,
      packageName: 'Chân dung',
      startsAt: NOW,
      endsAt: NOW,
      includes: { photoCount: 30, extras: ['Hậu kỳ'] },
      holdExpiresAt: NOW,
      photographer: { slug: 'minh-anh', displayName: 'Minh Anh', phone: '+84901234567' },
      history: [
        { event: 'created', toStatus: 'awaiting_deposit', at: '2026-12-19T09:00:00Z' },
        { event: 'shoot_marked', at: '2026-12-19T09:30:00Z' },
        { event: 'claimed_paid', at: '2026-12-19T09:45:00Z' },
        {
          event: 'rescheduled',
          at: '2026-12-19T10:00:00Z',
          fromStartsAt: '2026-12-20T02:00:00Z',
          toStartsAt: '2026-12-21T02:00:00Z',
        },
      ],
    },
  };

  it('maps missing keys to null, history to UI event kinds (reschedule from/to), claimedPaidAt from RPC', () => {
    const b = mapBooking(customerGetBookingResultSchema.parse(detail), NOW);
    expect(b).toMatchObject({
      depositCode: 'SBK7M2Q9',
      location: null,
      note: null,
      cancelPolicy: null,
      claimedPaidAt: '2026-12-19T09:45:00Z',
      holdExpiresAt: NOW,
      canReview: false,
      photographer: { slug: 'minh-anh', displayName: 'Minh Anh', phone: '+84901234567' },
    });
    expect(b.events.map((e) => e.kind)).toEqual(['held', 'claimed_paid', 'rescheduled']);
    expect(b.events[2]).toEqual({
      at: '2026-12-19T10:00:00Z',
      kind: 'rescheduled',
      fromStartsAt: '2026-12-20T02:00:00Z',
      toStartsAt: '2026-12-21T02:00:00Z',
    });
    expect(b.includes).toMatchObject({ photoCount: 30, extras: ['Hậu kỳ'], locationCount: null });
    expect(b.refundSummary).toBeUndefined();
  });

  it('takes canReview and review.canEdit from the server instead of deriving them', () => {
    const withReview = {
      ...detail,
      booking: {
        ...detail.booking,
        canReview: true,
        review: { rating: 5, status: 'published', editableUntil: '2000-01-01T00:00:00Z', canEdit: true },
      },
    };
    const b = mapBooking(customerGetBookingResultSchema.parse(withReview), NOW);
    expect(b.canReview).toBe(true);
    expect(b.review).toMatchObject({ canEdit: true, ownerReplied: false });
    const locked = mapBooking(
      customerGetBookingResultSchema.parse({
        ...withReview,
        booking: { ...withReview.booking, review: { ...withReview.booking.review, canEdit: false } },
      }),
      NOW,
    );
    expect(locked.review?.canEdit).toBe(false);
  });

  it('keeps refundSummary for cancelled bookings', () => {
    const b = mapBooking(
      customerGetBookingResultSchema.parse({
        ...detail,
        booking: {
          ...detail.booking,
          status: 'cancelled',
          depositCode: undefined,
          refundSummary: { kind: 'partial', amountVnd: 100_000 },
        },
      }),
      NOW,
    );
    expect(b.refundSummary).toEqual({ kind: 'partial', amountVnd: 100_000 });
  });

  it('summaryOnly (> 30 days) maps to a minimal booking without contact', () => {
    const b = mapBooking(
      customerGetBookingResultSchema.parse({
        ok: true,
        summaryOnly: true,
        booking: {
          bookingId: ID,
          status: 'completed',
          packageName: 'Chân dung',
          startsAt: NOW,
          photographer: { slug: 'minh-anh', displayName: 'Minh Anh' },
        },
      }),
      NOW,
    );
    expect(b).toMatchObject({ status: 'completed', totalVnd: 0, events: [], serverNow: NOW });
    expect(b.photographer).toEqual({ slug: 'minh-anh', displayName: 'Minh Anh' });
  });
});
