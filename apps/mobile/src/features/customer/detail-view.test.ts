import type { CustomerBooking } from '@/data/customer-types';
import { hasContact, todoFor } from './detail-view';

const base: CustomerBooking = {
  bookingId: 'b1',
  status: 'awaiting_deposit',
  serverNow: '2026-12-19T03:00:00.000Z',
  clientClaimedPaid: false,
  claimedPaidAt: null,
  totalVnd: 1_500_000,
  depositVnd: 450_000,
  remainingVnd: 1_050_000,
  canMarkShoot: false,
  review: null,
  depositCode: 'SBK7M2KQ',
  startsAt: '2026-12-21T01:00:00.000Z',
  endsAt: '2026-12-21T03:00:00.000Z',
  packageName: 'Chân dung',
  includes: {
    categoryId: null,
    photoCount: null,
    locationCount: null,
    deliveryDays: null,
    extras: [],
  },
  location: null,
  note: null,
  cancelPolicy: null,
  holdExpiresAt: '2026-12-19T09:00:00.000Z',
  photographer: { slug: 'minh-anh', displayName: 'Minh Anh', phone: '+84901234567' },
  events: [],
  canReview: false,
  reviewed: false,
};

describe('todoFor (docs/25 §4.2, ADR-006)', () => {
  it('awaiting deposit → pay action, plain card', () => {
    const t = todoFor(base);
    expect(t.action).toBe('pay');
    expect(t.warm).toBe(false);
    expect(t.text).toContain('Chuyển cọc 450.000');
  });

  it('after the customer claims: warm E1 card, no button, never says received', () => {
    const t = todoFor({
      ...base,
      clientClaimedPaid: true,
      claimedPaidAt: '2026-12-19T04:00:00.000Z',
    });
    expect(t.warm).toBe(true);
    expect(t.action).toBeNull();
    expect(t.text).toContain('Bạn đã báo chuyển');
    expect(t.text).toContain('Chờ thợ kiểm tra');
    expect(t.text).not.toMatch(/đã nhận|đã thanh toán/i);
  });

  it('pending with deposit (tier new) tells the customer the photographer will call', () => {
    const t = todoFor({ ...base, status: 'pending_confirmation', holdExpiresAt: null });
    expect(t.text).toContain('thợ sẽ gọi hoặc nhắn');
  });

  it('pending with 0% deposit says the photographer is reviewing', () => {
    const t = todoFor({
      ...base,
      status: 'pending_confirmation',
      depositVnd: 0,
      holdExpiresAt: null,
    });
    expect(t.text).toBe('Thợ đang xem yêu cầu của bạn.');
  });

  it('completed: review / edit by state; no entry otherwise', () => {
    expect(todoFor({ ...base, status: 'completed', canReview: true }).action).toBe('review');
    const review = { rating: 5, body: null, status: 'published', editableUntil: 'x', ownerReplied: false } as const;
    expect(
      todoFor({ ...base, status: 'completed', reviewed: true, review: { ...review, canEdit: true } }).action,
    ).toBe('editReview');
    expect(
      todoFor({ ...base, status: 'completed', reviewed: true, review: { ...review, canEdit: false } }).action,
    ).toBeNull();
    expect(todoFor({ ...base, status: 'completed' }).action).toBeNull();
  });

  it('confirmed offers "Đã chụp xong" only when the server says canMarkShoot', () => {
    const t = todoFor({ ...base, status: 'confirmed', canMarkShoot: true });
    expect(t.action).toBe('markShoot');
  });

  it.each(['confirmed', 'expired', 'cancelled', 'no_show'] as const)(
    '%s has no bottom action',
    (status) => {
      expect(todoFor({ ...base, status }).action).toBeNull();
    },
  );
});

describe('hasContact (D10)', () => {
  it('hides the group when the server omitted phone and zalo', () => {
    expect(hasContact(base)).toBe(true);
    expect(hasContact({ ...base, photographer: { slug: 'x', displayName: 'X' } })).toBe(false);
  });
});
