/**
 * Kiểm tra tích hợp với Supabase local (pnpm db:start). Mặc định bỏ qua; chạy bằng:
 *   EXPO_PUBLIC_SUPABASE_URL=... EXPO_PUBLIC_SUPABASE_ANON_KEY=... pnpm --filter @shotbook/mobile test:it
 * Đi trọn BF-01 bằng OTP thật (mã đọc từ Mailpit local) rồi BF-06/BF-04 qua RPC — chỉ dùng anon key.
 */
import { createSupabaseRepository } from './supabase-repository';
import { itEnv, signInNewOwner } from './it-helpers';

const run = itEnv.url && itEnv.anonKey ? describe : describe.skip;

run('Supabase repository (integration)', () => {
  it('BF-01 → BF-06 → BF-04 against local Supabase', async () => {
    const db = await signInNewOwner('it');
    const suffix = Date.now().toString(36);

    const repo = createSupabaseRepository(db);
    expect(await repo.load()).toBeNull(); // chưa có hồ sơ → M2 bước 1

    const slug = `it-${suffix}`;
    expect(await repo.checkSlug(slug)).toEqual({ ok: true, value: true });
    expect(await repo.checkSlug('admin')).toEqual({ ok: true, value: false });
    expect((await repo.completeOnboarding({ slug, displayName: 'Thợ IT' })).ok).toBe(true);

    let data = await repo.load();
    expect(data?.profile).toMatchObject({ slug, displayName: 'Thợ IT', bank: null });
    expect(data?.packages).toHaveLength(0); // bỏ dở ở đây → lần sau vào bước 2

    expect(
      (await repo.createFirstPackage({ name: 'Chân dung', priceVnd: 1_500_000, durationMin: 120 }))
        .ok,
    ).toBe(true);
    data = await repo.load();
    expect(data?.packages).toEqual([
      expect.objectContaining({ name: 'Chân dung', priceVnd: 1_500_000, depositPercent: 30 }),
    ]);
    expect(data?.availability).toHaveLength(6);
    expect(data?.availability[0]).toMatchObject({ start: '09:00', end: '18:00' });

    // Vừa đăng nhập (amr mới) → được lưu tài khoản nhận cọc (BR-12 chỉ chặn khi quá 10 phút).
    expect(
      await repo.updateBank({ bin: '970436', accountNo: '0123456789', accountName: 'THO IT' }),
    ).toEqual({ ok: true, value: undefined });

    const pkg = data?.packages[0];
    if (!pkg) throw new Error('package missing');
    const startsAt = new Date(Date.now() + 3 * 86_400_000).toISOString();
    const booking = await repo.createManualBooking({
      client: { kind: 'new', name: 'Khách IT', phone: '+84903111222' },
      packageId: pkg.id,
      packageName: pkg.name,
      durationMin: pkg.durationMin,
      totalVnd: pkg.priceVnd,
      depositVnd: 450_000,
      paidVnd: 0,
      startsAt,
      endsAt: new Date(Date.parse(startsAt) + 120 * 60_000).toISOString(),
    });
    if (!booking.ok) throw new Error(booking.error);

    // Trùng giờ → exclusion constraint ở DB
    const clash = await repo.createManualBooking({
      client: { kind: 'new', name: 'Khách 2', phone: '+84903111333' },
      packageId: pkg.id,
      packageName: pkg.name,
      durationMin: pkg.durationMin,
      totalVnd: pkg.priceVnd,
      depositVnd: 450_000,
      paidVnd: 0,
      startsAt,
      endsAt: startsAt,
    });
    expect(clash).toEqual({ ok: false, error: 'SLOT_TAKEN' });

    const id = booking.value.bookingId;
    expect((await repo.setBookingStatus(id, 'confirmed', { amountVnd: 400_000 })).ok).toBe(true);
    expect(await repo.setBookingStatus(id, 'confirmed')).toEqual({
      ok: false,
      error: 'INVALID_TRANSITION',
    });

    data = await repo.load();
    expect(data?.profile.bank).toEqual({
      bin: '970436',
      accountLast4: '6789',
      accountName: 'THO IT',
    });
    expect(data?.bookings.find((b) => b.id === id)).toMatchObject({
      status: 'confirmed',
      paidVnd: 400_000,
      clientName: 'Khách IT',
    });
    expect(data?.clients.map((c) => c.name)).toEqual(['Khách IT']);
    expect(data?.events.filter((e) => e.bookingId === id).map((e) => e.kind)).toEqual([
      'created',
      'confirmed',
    ]);

    // Push: gắn token của máy → bật; đăng xuất gỡ token → tắt (RLS chỉ cho xoá token của mình)
    const token = `ExponentPushToken[it${Date.now().toString(36)}xyz]`;
    expect(data?.profile.pushEnabled).toBe(false);
    expect(await repo.registerDevice(token, 'android')).toEqual({ ok: true, value: undefined });
    expect(await repo.registerDevice('not-a-token', 'android')).toEqual({
      ok: false,
      error: 'VALIDATION',
    });
    expect((await repo.load())?.profile.pushEnabled).toBe(true);
    expect(await repo.unregisterDevice(token)).toEqual({ ok: true, value: undefined });
    expect((await repo.load())?.profile.pushEnabled).toBe(false);
  });
});
