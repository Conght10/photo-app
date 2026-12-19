import { describe, expect, it } from 'vitest';
import { buildPushContent } from './push';

const TZ = 'Asia/Ho_Chi_Minh';
const ID = '6f1c2d3e-4b5a-4c7d-8e9f-0a1b2c3d4e5f';

describe('buildPushContent (docs/04 §6)', () => {
  it('booking_created awaiting deposit: local time + deposit, no client data', () => {
    const c = buildPushContent(
      'booking_created',
      {
        bookingId: ID,
        startsAt: '2026-12-20T02:00:00Z',
        depositVnd: 450000,
        status: 'awaiting_deposit',
      },
      TZ,
    );
    expect(c).toEqual({
      title: 'Có lịch mới',
      body: '20/12 09:00 · Chờ cọc 450.000 ₫',
      data: { kind: 'booking_created', bookingId: ID },
    });
  });

  it('booking_created without deposit asks for approval', () => {
    const c = buildPushContent(
      'booking_created',
      {
        bookingId: ID,
        startsAt: '2026-12-20T02:00:00Z',
        depositVnd: 0,
        status: 'pending_confirmation',
      },
      TZ,
    );
    expect(c?.body).toBe('20/12 09:00 · Chờ bạn duyệt');
  });

  it('claimed_paid shows amount and deposit code', () => {
    expect(
      buildPushContent(
        'claimed_paid',
        { bookingId: ID, depositVnd: 300000, depositCode: 'SB7K2M9Q' },
        TZ,
      ),
    ).toEqual({
      title: 'Khách báo đã chuyển cọc',
      body: '300.000 ₫ · SB7K2M9Q — kiểm tra tài khoản và xác nhận',
      data: { kind: 'claimed_paid', bookingId: ID },
    });
  });

  it('hold_expiring uses absolute expiry time in the profile timezone', () => {
    const c = buildPushContent(
      'hold_expiring',
      { bookingId: ID, startsAt: '2026-12-20T02:00:00Z', holdExpiresAt: '2026-12-18T08:30:00Z' },
      TZ,
    );
    expect(c?.body).toBe('Lịch 20/12 09:00 hết hạn giữ chỗ lúc 15:30');
  });

  it('account-level kinds have no bookingId', () => {
    expect(buildPushContent('bank_changed', { accountLast4: '1234' }, TZ)).toEqual({
      title: 'Tài khoản nhận cọc đã đổi',
      body: '…1234. Không phải bạn? Mở app ngay.',
      data: { kind: 'bank_changed' },
    });
    expect(buildPushContent('hold_limit', { pending: 10 }, TZ)?.body).toContain('10 lịch');
    expect(buildPushContent('tomorrow_reminder', { count: 2 }, TZ)?.body).toBe(
      'Bạn có 2 lịch chụp ngày mai.',
    );
    expect(buildPushContent('plan_changed', { plan: 'free' }, TZ)?.body).toContain('miễn phí');
    expect(buildPushContent('profile_suspended', {}, TZ)?.data).toEqual({
      kind: 'profile_suspended',
    });
    expect(buildPushContent('pending_reminder', { bookingId: ID }, TZ)?.data.bookingId).toBe(ID);
  });

  it('rejects malformed payloads instead of sending something wrong', () => {
    expect(
      buildPushContent('booking_created', { bookingId: 'x', startsAt: 'nope' }, TZ),
    ).toBeNull();
    expect(
      buildPushContent(
        'claimed_paid',
        { bookingId: ID, depositVnd: 1.5, depositCode: 'SB7K2M9Q' },
        TZ,
      ),
    ).toBeNull();
    expect(
      buildPushContent(
        'claimed_paid',
        { bookingId: ID, depositVnd: 1, depositCode: '0912345678' },
        TZ,
      ),
    ).toBeNull();
    expect(buildPushContent('bank_changed', { accountLast4: '0123456789' }, TZ)).toBeNull();
    expect(buildPushContent('tomorrow_reminder', { count: 0 }, TZ)).toBeNull();
    expect(buildPushContent('unknown_kind', {}, TZ)).toBeNull();
    expect(buildPushContent('hold_limit', null, TZ)).toBeNull();
    expect(buildPushContent('hold_limit', [1], TZ)).toBeNull();
  });

  it('media_decision / appeal_decided: chỉ kết quả, không lý do (docs/28 §7.2)', () => {
    expect(buildPushContent('media_decision', { result: 'approved' }, TZ)?.title).toBe(
      'Ảnh mẫu đã được duyệt',
    );
    expect(buildPushContent('media_decision', { result: 'rejected' }, TZ)?.title).toBe(
      'Ảnh mẫu chưa được duyệt',
    );
    expect(
      buildPushContent('media_decision', { result: 'rejected', rejectCode: 'P01' }, TZ)?.body,
    ).not.toContain('P01');
    expect(buildPushContent('media_decision', { result: 'x' }, TZ)).toBeNull();
    expect(buildPushContent('appeal_decided', { result: 'upheld' }, TZ)?.title).toBe(
      'Khiếu nại được chấp nhận',
    );
    expect(buildPushContent('appeal_decided', { result: 'rejected' }, TZ)?.title).toBe(
      'Kết quả khiếu nại',
    );
    expect(buildPushContent('appeal_decided', {}, TZ)).toBeNull();
  });

  it('never leaks extra payload fields into the push', () => {
    const c = buildPushContent(
      'claimed_paid',
      {
        bookingId: ID,
        depositVnd: 1000,
        depositCode: 'SB7K2M9Q',
        phone: '+84901234567',
        note: 'x',
      },
      TZ,
    );
    expect(JSON.stringify(c)).not.toMatch(/84901234567|note/);
  });
});

describe('buildPushContent — khách (docs/28 §7.1)', () => {
  const at = '2026-12-20T02:00:00Z'; // 09:00 VN
  const hold = '2026-12-19T08:30:00Z'; // 15:30 VN
  const cus = (kind: string, payload: unknown) => buildPushContent(kind, payload, TZ, 'customer');

  it('booking_held: pay deadline when there is a hold, awaiting approval otherwise', () => {
    expect(
      cus('booking_held', {
        bookingId: ID,
        startsAt: at,
        holdExpiresAt: hold,
        photographerName: 'Minh',
        status: 'awaiting_deposit',
      }),
    ).toEqual({
      title: 'Đã giữ lịch',
      body: '20/12 09:00 với Minh. Chuyển cọc trước 15:30 để giữ chỗ.',
      data: { kind: 'booking_held', audience: 'customer', bookingId: ID },
    });
    expect(
      cus('booking_held', {
        bookingId: ID,
        startsAt: at,
        photographerName: 'Minh',
        status: 'pending_confirmation',
      })?.body,
    ).toBe('20/12 09:00 với Minh. Chờ thợ duyệt.');
  });
  it('hold_expired distinguishes approval expiry', () => {
    expect(cus('hold_expired', { bookingId: ID, startsAt: at })?.body).toBe(
      'Lịch 20/12 09:00 đã được nhả. Bạn có thể đặt lại.',
    );
    expect(cus('hold_expired', { bookingId: ID, startsAt: at, reason: 'approval' })?.body).toBe(
      'Thợ chưa xác nhận kịp, giờ này đã được mở lại.',
    );
  });
  it('deposit_confirmed / booking_cancelled / booking_rescheduled / booking_approved_pay / hold_expiring', () => {
    expect(cus('deposit_confirmed', { bookingId: ID, startsAt: at })?.title).toBe(
      'Thợ đã xác nhận cọc',
    );
    expect(cus('booking_cancelled', { bookingId: ID, startsAt: at })?.title).toBe('Lịch đã bị huỷ');
    expect(cus('booking_rescheduled', { bookingId: ID, startsAt: at })?.body).toBe(
      'Lịch mới: 20/12 09:00.',
    );
    expect(
      cus('booking_approved_pay', { bookingId: ID, startsAt: at, holdExpiresAt: hold })?.body,
    ).toBe('Chuyển cọc trước 15:30 để giữ chỗ.');
    expect(cus('hold_expiring', { bookingId: ID, startsAt: at, holdExpiresAt: hold })?.body).toBe(
      'Lịch 20/12 09:00 hết hạn giữ chỗ lúc 15:30.',
    );
  });
  it('rejects malformed customer payloads and unknown kinds; owner-only kinds are not customer kinds', () => {
    expect(cus('deposit_confirmed', { startsAt: at })).toBeNull();
    expect(cus('booking_held', { bookingId: ID, startsAt: at })).toBeNull();
    expect(
      cus('claimed_paid', { bookingId: ID, depositVnd: 1, depositCode: 'SB234567' }),
    ).toBeNull();
  });
  it('never leaks extra payload fields (phone/location/note) into the customer push', () => {
    const c = cus('deposit_confirmed', {
      bookingId: ID,
      startsAt: at,
      phone: '+84901234567',
      location: 'Hồ Gươm',
      note: 'x',
    });
    expect(JSON.stringify(c)).not.toMatch(/84901234567|Hồ Gươm/);
  });
  it('owner booking_created from the app mentions the origin, web does not', () => {
    const base = { bookingId: ID, startsAt: at, depositVnd: 450000, status: 'awaiting_deposit' };
    expect(buildPushContent('booking_created', { ...base, source: 'app' }, TZ)?.body).toBe(
      '20/12 09:00 · Chờ cọc 450.000 ₫ · Khách tìm thấy bạn trên app',
    );
    expect(buildPushContent('booking_created', base, TZ)?.body).toBe(
      '20/12 09:00 · Chờ cọc 450.000 ₫',
    );
  });
  it('new owner kinds carry no PII and no ids', () => {
    for (const [kind, payload] of [
      ['verification_decided', { result: 'approved' }],
      ['review_received', {}],
      ['review_hidden', {}],
      ['moderation_notice', {}],
      ['report_resolved', {}],
    ] as const) {
      const c = buildPushContent(kind, payload, TZ);
      expect(c?.data).toEqual({ kind });
      expect(c?.title).toBeTruthy();
    }
    expect(buildPushContent('verification_decided', { result: 'x' }, TZ)).toBeNull();
  });

  it('customer kinds: booking-less kinds work, review_prompt needs bookingId', () => {
    for (const kind of ['review_replied', 'review_hidden', 'moderation_notice', 'report_resolved', 'account_suspended']) {
      expect(buildPushContent(kind, {}, TZ, 'customer')?.data).toEqual({ kind, audience: 'customer' });
    }
    expect(buildPushContent('appeal_decided', { result: 'upheld' }, TZ, 'customer')?.title).toBe('Khiếu nại được chấp nhận');
    expect(buildPushContent('appeal_decided', {}, TZ, 'customer')).toBeNull();
    expect(buildPushContent('review_prompt', {}, TZ, 'customer')).toBeNull();
    expect(buildPushContent('review_prompt', { bookingId: ID }, TZ, 'customer')?.data).toEqual({
      kind: 'review_prompt',
      audience: 'customer',
      bookingId: ID,
    });
  });
});
