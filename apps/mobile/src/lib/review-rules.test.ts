import type { CustomerBooking } from '@/data/customer-types';
import {
  canMarkShoot,
  checkReview,
  reviewEntry,
  shortAuthorName,
  visibleScore,
} from './review-rules';
import { runGated } from './sign-in-gate';

const b = (over: Partial<CustomerBooking>): CustomerBooking =>
  ({
    status: 'confirmed',
    startsAt: '2026-12-21T01:00:00.000Z',
    endsAt: '2026-12-21T03:00:00.000Z',
    canReview: false,
    reviewed: false,
    shootMarkedAt: null,
    ...over,
  }) as CustomerBooking;

const AFTER = new Date('2026-12-22T00:00:00.000Z');

describe('visibleScore', () => {
  it('hides the score under 3 reviews', () => {
    expect(visibleScore({ score: 5, count: 2 })).toBeNull();
    expect(visibleScore({ score: 4.5, count: 3 })).toBe(4.5);
    expect(visibleScore({ score: null, count: 9 })).toBeNull();
  });
});

describe('reviewEntry', () => {
  it('offers "mark shoot" only after the shoot ended', () => {
    expect(reviewEntry(b({}), new Date('2026-12-21T02:00:00.000Z'))).toBeNull();
    expect(reviewEntry(b({}), AFTER)).toBe('mark_shoot');
    expect(canMarkShoot(b({ status: 'awaiting_deposit' }), AFTER)).toBe(false);
  });
  it('write once marked, edit once reviewed, nothing after the 30-day window', () => {
    expect(reviewEntry(b({ canReview: true }), AFTER)).toBe('write');
    expect(reviewEntry(b({ canReview: true, reviewed: true }), AFTER)).toBe('edit');
    expect(reviewEntry(b({ canReview: true }), new Date('2027-03-01T00:00:00.000Z'))).toBeNull();
  });
});

describe('checkReview', () => {
  it('requires 1–5 stars and a body ≤ 1000 chars', () => {
    expect(checkReview({ rating: null, body: '' })).toMatchObject({ ok: false, errors: { rating: true } });
    expect(checkReview({ rating: 5, body: 'x'.repeat(1001) })).toMatchObject({ ok: false, errors: { body: true } });
    expect(checkReview({ rating: 4, body: ' ổn ' })).toEqual({ ok: true, value: { rating: 4, body: 'ổn' } });
  });
});

describe('shortAuthorName', () => {
  it('shortens to given name + family initial', () => {
    expect(shortAuthorName('Trần Thu Lan')).toBe('Lan T.');
    expect(shortAuthorName('Lan')).toBe('Lan');
    expect(shortAuthorName('')).toBe('');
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
