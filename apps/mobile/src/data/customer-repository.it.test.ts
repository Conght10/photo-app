/**
 * Kiểm tra tích hợp phía khách với Supabase local (pnpm db:start). Mặc định bỏ qua; chạy bằng:
 *   EXPO_PUBLIC_SUPABASE_URL=... EXPO_PUBLIC_SUPABASE_ANON_KEY=... pnpm --filter @shotbook/mobile test:it
 * (Node 20: NODE_OPTIONS=--experimental-websocket.) Cần Docker: test lùi `created_at` của khách qua `docker exec`
 * (rào D7 "tài khoản < 10 phút").
 * BR-75 (bậc Mới → chờ thợ duyệt), BR-05 (1 lịch chờ cọc/thợ), BR-08 (báo đã chuyển không đổi trạng thái), BR-14.
 */
import { addDays, epochToLocalDate, weekdayOf, zonedToEpoch } from '@shotbook/shared';
import { createSupabaseCustomerRepository } from './customer-supabase';
import { createSupabaseRepository } from './supabase-repository';
import { backdateAccount, itEnv, signInNewOwner } from './it-helpers';

const run = itEnv.url && itEnv.anonKey ? describe : describe.skip;
const TZ = 'Asia/Ho_Chi_Minh';

/** 10:00 giờ VN của ngày làm việc (T2–T7) cách hôm nay ≥ 4 ngày, và `offset` ngày làm việc tiếp theo. */
function slotStart(offset: number): string {
  let date = addDays(epochToLocalDate(Date.now(), TZ), 4);
  let skipped = 0;
  for (;;) {
    if (weekdayOf(date) !== 0) {
      if (skipped === offset) break;
      skipped += 1;
    }
    date = addDays(date, 1);
  }
  return new Date(zonedToEpoch(date, 10 * 60, TZ)).toISOString();
}

run('Customer repository (integration)', () => {
  it('ensure → get_me → book (new tier) → approve → pay → claim → list → get', async () => {
    // Thợ có hồ sơ, gói, tài khoản nhận cọc.
    const ownerDb = await signInNewOwner('own');
    const owner = createSupabaseRepository(ownerDb);
    const slug = `ci-${Date.now().toString(36)}`;
    expect((await owner.completeOnboarding({ slug, displayName: 'Thợ Khách IT' })).ok).toBe(true);
    expect(
      (await owner.createFirstPackage({ name: 'Chân dung', priceVnd: 1_500_000, durationMin: 120 }))
        .ok,
    ).toBe(true);
    expect(
      (await owner.updateBank({ bin: '970436', accountNo: '0123456789', accountName: 'THO IT' }))
        .ok,
    ).toBe(true);
    const pkg = (await owner.load())?.packages[0];
    if (!pkg) throw new Error('package missing');

    // Khách: chưa có hồ sơ → ACCOUNT_REQUIRED, rồi tạo hồ sơ.
    const customerDb = await signInNewOwner('cus');
    const repo = createSupabaseCustomerRepository(customerDb);
    expect(await repo.getMe()).toEqual({ ok: false, error: 'ACCOUNT_REQUIRED' });

    // SĐT khách là duy nhất (customer_profiles_phone_active): mỗi lần chạy một số mới để chạy lại được.
    const phoneTail = String(Date.now() % 1_000_000).padStart(6, '0');
    const ensured = await repo.ensureProfile({
      displayName: 'Khách IT',
      phone: `0903${phoneTail}`,
      termsVersion: 'terms-2026-12',
    });
    if (!ensured.ok) throw new Error(ensured.error);
    expect(ensured.value).toMatchObject({
      displayName: 'Khách IT',
      phone: `+84903${phoneTail}`,
      isOwner: false,
      pendingDeletion: false,
      notifyShootReminders: true,
      trust: { level: 'new', completedCount: 0, distinctOwners: 0, nextLevel: 'trusted' },
    });
    expect(ensured.value.email).toMatch(/@example\.com$/);
    // Idempotent: không ghi đè tên đã có.
    const again = await repo.ensureProfile({
      displayName: 'Tên khác',
      phone: null,
      termsVersion: 'terms-2026-12',
    });
    expect(again.ok && again.value.displayName).toBe('Khách IT');

    // updateProfile (column grant): đổi tên + tắt nhắc.
    const upd = await repo.updateProfile({ displayName: 'Khách IT 2', notifyReviewPrompts: false });
    expect(upd.ok && upd.value).toMatchObject({
      displayName: 'Khách IT 2',
      notifyReviewPrompts: false,
    });
    expect(await repo.updateProfile({ phone: 'abc' })).toMatchObject({
      ok: false,
      error: 'VALIDATION',
    });

    // Tài khoản < 10 phút chưa được giữ lịch (D7).
    const input = {
      slug,
      packageId: pkg.id,
      startsAt: slotStart(0),
      contact: {},
      location: 'Hồ Gươm',
      note: 'Ghi chú IT',
      privacyVersion: 'privacy-2026-12',
      clientRequestId: crypto.randomUUID(),
    };
    const early = await repo.createBooking(input);
    expect(early).toMatchObject({ ok: false, error: 'RATE_LIMITED' });
    expect(early.ok === false && early.retryAfterSec).toBeGreaterThan(0);

    const uid = ensured.value.id;
    backdateAccount(uid);

    // Bậc Mới → chờ thợ duyệt dù cọc > 0 (BR-75), không có hạn giữ.
    const created = await repo.createBooking(input);
    if (!created.ok) throw new Error(created.error);
    expect(created.value).toMatchObject({ status: 'pending_confirmation', holdExpiresAt: null });
    const id = created.value.bookingId;
    // Gửi lại cùng clientRequestId → đúng booking cũ.
    const replay = await repo.createBooking(input);
    expect(replay.ok && replay.value.bookingId).toBe(id);
    // Bậc Mới: tối đa 1 lịch chờ trên toàn app → HOLD_LIMIT kèm existingBookingId.
    const second = await repo.createBooking({
      ...input,
      startsAt: slotStart(1),
      clientRequestId: crypto.randomUUID(),
    });
    expect(second).toMatchObject({ ok: false, error: 'HOLD_LIMIT', scope: 'per_account' });

    // Chưa tới lúc thanh toán / báo chuyển.
    expect(await repo.getBookingPayment(id)).toEqual({ ok: false, error: 'INVALID_TRANSITION' });
    expect(await repo.claimPaid(id)).toEqual({ ok: false, error: 'INVALID_TRANSITION' });

    // Thợ duyệt → chờ cọc.
    const approved = await ownerDb.rpc('owner_set_booking_status', {
      p_booking_id: id,
      p_to: 'awaiting_deposit',
    } as never);
    expect(approved.error).toBeNull();

    const pay = await repo.getBookingPayment(id);
    if (!pay.ok) throw new Error(pay.error);
    expect(pay.value).toMatchObject({
      payment: { bankBin: '970436', accountNo: '0123456789', accountName: 'THO IT' },
      depositVnd: 450_000,
      clientClaimedPaid: false,
    });
    expect(pay.value.depositCode).toMatch(/^SB[2-9A-HJ-NP-Z]{6}$/);

    // BR-08: báo đã chuyển không đổi trạng thái, idempotent.
    const claim = await repo.claimPaid(id);
    expect(claim.ok && claim.value.holdExpiresAt).not.toBeNull();
    expect((await repo.claimPaid(id)).ok).toBe(true);

    const list = await repo.listBookings({ scope: 'upcoming' });
    if (!list.ok) throw new Error(list.error);
    expect(list.value.nextCursor).toBeNull();
    expect(list.value.items).toEqual([
      expect.objectContaining({
        bookingId: id,
        status: 'awaiting_deposit',
        packageName: 'Chân dung',
        totalVnd: 1_500_000,
        depositVnd: 450_000,
        clientClaimedPaid: true,
        photographer: expect.objectContaining({ slug, displayName: 'Thợ Khách IT' }),
      }),
    ]);
    expect((await repo.listBookings({ scope: 'past' })).ok).toBe(true);

    const detail = await repo.getBooking(id);
    if (!detail.ok) throw new Error(detail.error);
    expect(detail.value).toMatchObject({
      bookingId: id,
      status: 'awaiting_deposit',
      clientClaimedPaid: true,
      remainingVnd: 1_050_000,
      location: 'Hồ Gươm',
      note: 'Ghi chú IT',
      canReview: false,
    });
    expect(detail.value.depositCode).toBe(pay.value.depositCode);
    expect(detail.value.claimedPaidAt).not.toBeNull();
    expect(detail.value.events.map((e) => e.kind)).toEqual(['held', 'claimed_paid']);

    // Khách khác không đọc được lịch này.
    const other = createSupabaseCustomerRepository(await signInNewOwner('oth'));
    expect(await other.getBooking(id)).toEqual({ ok: false, error: 'ACCOUNT_REQUIRED' });

    // Push token khách.
    const token = `ExponentPushToken[ci${Date.now().toString(36)}xyz00]`;
    expect(await repo.registerDevice(token, 'android')).toEqual({ ok: true, value: undefined });
    expect(await repo.unregisterDevice(token)).toEqual({ ok: true, value: undefined });
  });

  it('trang thợ và giờ trống qua RPC (không cần web)', async () => {
    const ownerDb = await signInNewOwner('pubo');
    const owner = createSupabaseRepository(ownerDb);
    const slug = `cp-${Date.now().toString(36)}`;
    expect((await owner.completeOnboarding({ slug, displayName: 'Thợ Trang IT' })).ok).toBe(true);
    expect(
      (await owner.createFirstPackage({ name: 'Chân dung', priceVnd: 1_500_000, durationMin: 120 }))
        .ok,
    ).toBe(true);
    const pkg = (await owner.load())?.packages[0];
    if (!pkg) throw new Error('package missing');

    const repo = createSupabaseCustomerRepository(await signInNewOwner('pub'));
    expect(await repo.getPhotographerPage('khong-ton-tai-xyz')).toEqual({
      ok: false,
      error: 'NOT_FOUND',
    });
    const page = await repo.getPhotographerPage(slug);
    if (!page.ok) throw new Error(page.error);
    expect(page.value).toMatchObject({
      slug,
      displayName: 'Thợ Trang IT',
      isSelf: false,
      packages: [{ id: pkg.id, durationMin: 120 }],
    });
    // Giá trị thật từ hồ sơ thợ (không còn mặc định 6/24 của app).
    expect(page.value.holdHours).toBeGreaterThan(0);
    expect(page.value.minNoticeHours).toBeGreaterThan(0);

    const from = addDays(epochToLocalDate(Date.now(), TZ), 4);
    const slots = await repo.getSlots({ slug, packageId: pkg.id, from, to: addDays(from, 6) });
    if (!slots.ok) throw new Error(slots.error);
    expect(Object.keys(slots.value.slots)).toHaveLength(7);
    expect(slots.value.timeZone).toBe(TZ);
  });
});
