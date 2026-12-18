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

  it('CRUD gói / giờ rảnh / ngày nghỉ / tài khoản, huỷ có hoàn tiền (BF-08), link cọc mới, khách đã xoá', async () => {
    const db = await signInNewOwner('crud');
    const repo = createSupabaseRepository(db);
    expect((await repo.completeOnboarding({ slug: `crud-${Date.now().toString(36)}`, displayName: 'Thợ CRUD' })).ok).toBe(true);

    // Gói: tạo → sửa → ẩn
    expect((await repo.savePackage({ name: 'Gói A', priceVnd: 1_000_000, durationMin: 60, depositPercent: 50 })).ok).toBe(true);
    const data = await repo.load();
    const pkg = data?.packages.find((p) => p.name === 'Gói A');
    if (!pkg) throw new Error('package missing');
    expect(pkg).toMatchObject({ priceVnd: 1_000_000, depositPercent: 50 });
    expect((await repo.savePackage({ id: pkg.id, name: 'Gói A+', priceVnd: 1_200_000, durationMin: 90, depositPercent: 30 })).ok).toBe(true);
    expect((await repo.load())?.packages.find((p) => p.id === pkg.id)).toMatchObject({ name: 'Gói A+', priceVnd: 1_200_000, durationMin: 90 });
    expect(await repo.savePackage({ name: 'Sai', priceVnd: -5, durationMin: 60, depositPercent: 30 })).toEqual({ ok: false, error: 'VALIDATION' });

    // Giờ rảnh thay toàn bộ + ngày nghỉ bật/tắt
    expect((await repo.setAvailability([{ weekday: 1, start: '08:00', end: '12:00' }, { weekday: 1, start: '13:00', end: '17:00' }])).ok).toBe(true);
    expect((await repo.load())?.availability).toEqual([
      { weekday: 1, start: '08:00', end: '12:00' },
      { weekday: 1, start: '13:00', end: '17:00' },
    ]);
    // Lô sai (chồng giờ) bị từ chối, giờ cũ giữ nguyên (RPC atomic)
    expect(await repo.setAvailability([{ weekday: 2, start: '08:00', end: '12:00' }, { weekday: 2, start: '11:00', end: '14:00' }])).toEqual({ ok: false, error: 'VALIDATION' });
    expect((await repo.load())?.availability).toHaveLength(2);
    const day = new Date(Date.now() + 10 * 86_400_000 + 7 * 3600_000).toISOString().slice(0, 10);
    expect((await repo.setDayOff(day, true)).ok).toBe(true);
    expect((await repo.load())?.timeOffDays.has(day)).toBe(true);
    expect((await repo.setDayOff(day, false)).ok).toBe(true);
    expect((await repo.load())?.timeOffDays.has(day)).toBe(false);

    expect((await repo.updateBank({ bin: '970436', accountNo: '0123456789', accountName: 'THO CRUD' })).ok).toBe(true);
    expect((await repo.load())?.profile.bank?.accountLast4).toBe('6789');

    // BF-08: đã nhận cọc → huỷ phải nói rõ hoàn bao nhiêu; hoàn ≤ đã nhận
    const mk = async (phone: string, hours: number, paid: number) => {
      const startsAt = new Date(Date.now() + (3 * 24 + hours) * 3600_000).toISOString();
      const r = await repo.createManualBooking({
        client: { kind: 'new', name: 'Khách', phone },
        packageId: pkg.id, packageName: pkg.name, durationMin: 60, totalVnd: 1_200_000,
        depositVnd: 300_000, paidVnd: paid, startsAt, endsAt: startsAt,
      });
      if (!r.ok) throw new Error(r.error);
      return r.value.bookingId;
    };
    const paidId = await mk('+84903222001', 0, 300_000);
    expect(await repo.setBookingStatus(paidId, 'cancelled', { note: 'owner:busy' })).toEqual({ ok: false, error: 'VALIDATION' });
    expect(await repo.setBookingStatus(paidId, 'cancelled', { refundVnd: 300_001 })).toEqual({ ok: false, error: 'VALIDATION' });
    expect((await repo.setBookingStatus(paidId, 'cancelled', { refundVnd: 100_000, note: 'owner:busy' })).ok).toBe(true);
    expect((await repo.load())?.bookings.find((b) => b.id === paidId)).toMatchObject({ status: 'cancelled', paidVnd: 200_000 });

    // BF-04: tạo lại token → token đổi
    const waitId = await mk('+84903222002', 5, 0);
    const before = (await repo.load())?.bookings.find((b) => b.id === waitId)?.publicToken;
    const rotated = await repo.rotateBookingToken(waitId);
    if (!rotated.ok) throw new Error(rotated.error);
    expect(rotated.value.publicToken).not.toBe(before);
    expect((await repo.load())?.bookings.find((b) => b.id === waitId)?.publicToken).toBe(rotated.value.publicToken);

    // A3: khách đã xoá mềm được hồi sinh khi đặt lại cùng SĐT
    expect((await repo.setBookingStatus(waitId, 'cancelled')).ok).toBe(true);
    const client = (await repo.load())?.clients.find((c) => c.phone === '+84903222002');
    if (!client) throw new Error('client missing');
    expect((await repo.deleteClient(client.id)).ok).toBe(true);
    expect((await repo.load())?.clients.some((c) => c.phone === '+84903222002')).toBe(false);
    await mk('+84903222002', 8, 0);
    expect((await repo.load())?.clients.filter((c) => c.phone === '+84903222002')).toHaveLength(1);
  });
});
