import {
  breakdown,
  checkContact,
  emptyDraft,
  holdFailureView,
  holdOutcome,
  missingStep,
  needsApproval,
  slotStillValid,
} from './booking-form';

describe('breakdown (display only; server recomputes, BR-01)', () => {
  it('splits price into deposit and remainder in whole dong', () => {
    expect(breakdown({ priceVnd: 1_500_000, depositPercent: 30 })).toEqual({
      total: 1_500_000,
      deposit: 450_000,
      remaining: 1_050_000,
    });
  });
  it('0% deposit has no deposit', () => {
    expect(breakdown({ priceVnd: 500_000, depositPercent: 0 })).toEqual({
      total: 500_000,
      deposit: 0,
      remaining: 500_000,
    });
  });
});

describe('checkContact (D17: phone required, E.164)', () => {
  it('normalises phone and optional zalo', () => {
    const r = checkContact({
      name: ' Trần Thu Lan ',
      phone: '0912 345 678',
      zalo: '+84 912 345 679',
    });
    expect(r).toEqual({
      ok: true,
      value: { name: 'Trần Thu Lan', phone: '+84912345678', zalo: '+84912345679' },
    });
  });
  it('empty zalo means same number', () => {
    const r = checkContact({ name: 'Lan', phone: '0912345678', zalo: '' });
    expect(r.ok && r.value.zalo).toBeNull();
  });
  it('reports the field that is wrong', () => {
    const r = checkContact({ name: '', phone: '12345', zalo: 'abc' });
    expect(r).toEqual({
      ok: false,
      errors: {
        name: 'Nhập họ tên của bạn.',
        phone: 'Số điện thoại chưa đúng. Ví dụ: 0912 345 678.',
        zalo: 'Số điện thoại chưa đúng. Ví dụ: 0912 345 678.',
      },
    });
  });
});

describe('missingStep', () => {
  const draft = emptyDraft('minh-anh', 'pk');
  it('time is asked first, then phone', () => {
    expect(missingStep(draft, false)).toBe('time');
    expect(missingStep({ ...draft, startsAt: '2026-12-21T01:00:00.000Z' }, false)).toBe('phone');
    expect(missingStep({ ...draft, startsAt: '2026-12-21T01:00:00.000Z' }, true)).toBeNull();
  });
});

describe('holdFailureView (docs/28 §5.1 → docs/25 K3)', () => {
  const ctx = { minNoticeHours: 24, trust: 'returning' } as const;
  it('SLOT_TAKEN clears the chosen slot', () => {
    const v = holdFailureView({ error: 'SLOT_TAKEN' }, ctx);
    expect(v.clearSlot).toBe(true);
    expect(v.message).toBe('Giờ này vừa có người đặt. Chọn giờ khác nhé.');
  });
  it('TOO_SOON mentions the notice hours', () => {
    expect(holdFailureView({ error: 'TOO_SOON' }, ctx).message).toBe(
      'Thợ cần đặt trước ít nhất 24 giờ.',
    );
  });
  it('HOLD_LIMIT per_owner offers the existing booking', () => {
    const v = holdFailureView(
      { error: 'HOLD_LIMIT', scope: 'per_owner', existingBookingId: 'b1' },
      ctx,
    );
    expect(v.message).toBe('Bạn đang có một lịch chờ cọc với thợ này.');
    expect(v.action).toEqual({ kind: 'existing', bookingId: 'b1' });
  });
  it('HOLD_LIMIT per_account says 3 holds; new tier says wait for the photographer (BR-75)', () => {
    expect(holdFailureView({ error: 'HOLD_LIMIT', scope: 'per_account' }, ctx).message).toContain(
      '3 lịch',
    );
    expect(
      holdFailureView({ error: 'HOLD_LIMIT', scope: 'per_account' }, { ...ctx, trust: 'new' })
        .message,
    ).toBe('Bạn đang có một lịch chờ thợ xác nhận. Đợi thợ liên hệ rồi đặt thêm nhé.');
  });
  it('PHONE_REQUIRED shows under the phone field', () => {
    const v = holdFailureView({ error: 'VALIDATION', detail: 'PHONE_REQUIRED' }, ctx);
    expect(v.phoneError).toBe(true);
  });
  it('ACCOUNT_REQUIRED sends back to sign-in; network keeps selections', () => {
    expect(holdFailureView({ error: 'ACCOUNT_REQUIRED' }, ctx).action).toEqual({ kind: 'signIn' });
    expect(holdFailureView({ error: 'NETWORK' }, ctx).message).toBe(
      'Chưa kết nối được. Kiểm tra mạng rồi thử lại nhé.',
    );
  });
});

describe('holdOutcome (never trust a client guess about the next screen)', () => {
  it('BR-80: package approval (trusted tier) uses the approval toast; tier wins otherwise', () => {
    const r = { bookingId: 'b', status: 'pending_confirmation' as const, holdExpiresAt: null };
    const pkg = holdOutcome(r, 30, { packageApproval: true, tier: false });
    const tier = holdOutcome(r, 30, { packageApproval: true, tier: true });
    expect(pkg).toMatchObject({ kind: 'detail' });
    expect(pkg).not.toEqual(tier);
  });

  it('awaiting_deposit with a hold → K5', () => {
    expect(
      holdOutcome(
        { bookingId: 'b', status: 'awaiting_deposit', holdExpiresAt: '2026-12-19T09:00:00Z' },
        30,
      ),
    ).toEqual({ kind: 'pay', bookingId: 'b' });
  });
  it('pending_confirmation (tier new, BR-75) → K8 with "sent to photographer" toast', () => {
    expect(
      holdOutcome({ bookingId: 'b', status: 'pending_confirmation', holdExpiresAt: null }, 30),
    ).toEqual({ kind: 'detail', bookingId: 'b', toast: 'Đã gửi lịch cho thợ.' });
  });
  it('0% deposit → K8 with request toast', () => {
    expect(
      holdOutcome({ bookingId: 'b', status: 'pending_confirmation', holdExpiresAt: null }, 0),
    ).toEqual({ kind: 'detail', bookingId: 'b', toast: 'Đã gửi yêu cầu' });
  });
});

describe('needsApproval / slotStillValid', () => {
  it('new and restricted tiers need approval', () => {
    expect(needsApproval('new')).toBe(true);
    expect(needsApproval('restricted')).toBe(true);
    expect(needsApproval('trusted')).toBe(false);
    expect(needsApproval(null)).toBe(false);
  });
  it('a chosen slot must still be in the day list', () => {
    expect(slotStillValid('a', ['a', 'b'])).toBe(true);
    expect(slotStillValid('c', ['a', 'b'])).toBe(false);
    expect(slotStillValid(null, ['a'])).toBe(false);
  });
});
