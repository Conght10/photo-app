import type { CustomerBooking } from '@/data/customer-types';
import { checkReview, reviewEntry, visibleScore } from './review-rules';
import { runGated } from './sign-in-gate';

const b = (over: Partial<CustomerBooking>): CustomerBooking =>
  ({
    status: 'confirmed',
    startsAt: '2026-12-21T01:00:00.000Z',
    endsAt: '2026-12-21T03:00:00.000Z',
    canReview: false,
    reviewed: false,
    canMarkShoot: false,
    review: null,
    ...over,
  }) as CustomerBooking;

describe('visibleScore', () => {
  it('hides the score under 3 reviews', () => {
    expect(visibleScore({ score: 5, count: 2 })).toBeNull();
    expect(visibleScore({ score: 4.5, count: 3 })).toBe(4.5);
    expect(visibleScore({ score: null, count: 9 })).toBeNull();
  });
});

describe('reviewEntry (reads server flags only, no client-side window)', () => {
  it('offers "mark shoot" only when the server says canMarkShoot', () => {
    expect(reviewEntry(b({}))).toBeNull();
    expect(reviewEntry(b({ canMarkShoot: true }))).toBe('mark_shoot');
  });
  it('write when canReview, edit only while review.canEdit', () => {
    expect(reviewEntry(b({ canReview: true }))).toBe('write');
    const review = { rating: 5, body: null, status: 'published', editableUntil: 'x', ownerReplied: false } as const;
    expect(reviewEntry(b({ reviewed: true, review: { ...review, canEdit: true } }))).toBe('edit');
    expect(reviewEntry(b({ reviewed: true, review: { ...review, canEdit: false, ownerReplied: true } }))).toBeNull();
  });
});

describe('checkReview', () => {
  it('requires 1–5 stars and a body ≤ 1000 chars', () => {
    expect(checkReview({ rating: null, body: '' })).toMatchObject({ ok: false, errors: { rating: true } });
    expect(checkReview({ rating: 5, body: 'x'.repeat(1001) })).toMatchObject({ ok: false, errors: { body: true } });
    expect(checkReview({ rating: 4, body: ' ổn ' })).toEqual({ ok: true, value: { rating: 4, body: 'ổn' } });
  });
});

describe('runGated', () => {
  it('signed out → sign-in with reason + returnTo; signed in → runs the action', () => {
    const push = jest.fn();
    const action = jest.fn();
    runGated(true, 'save', '/p/minh-anh', push, action);
    expect(push).toHaveBeenCalledWith('/sign-in?reason=save&returnTo=%2Fp%2Fminh-anh');
    expect(action).not.toHaveBeenCalled();
    runGated(false, 'review', '/review/b1', push, action);
    expect(action).toHaveBeenCalledTimes(1);
  });
});
