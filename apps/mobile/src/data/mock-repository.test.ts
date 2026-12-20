import { createMockRepository } from './mock-repository';

describe('mock repository (mirrors owner_* RPC rules)', () => {
  it('BR-15: confirming a deposit records the amount actually received', async () => {
    const { repo, snapshot } = createMockRepository();
    const r = await repo.setBookingStatus('k7m2q9', 'confirmed', { amountVnd: 400_000 });
    expect(r.ok).toBe(true);
    expect(snapshot().bookings.find((b) => b.id === 'k7m2q9')).toMatchObject({
      status: 'confirmed',
      paidVnd: 400_000,
    });
  });

  it('rejects transitions the server would reject', async () => {
    const { repo } = createMockRepository();
    // q4s7v8 đã hoàn thành → không huỷ được nữa
    expect(await repo.setBookingStatus('q4s7v8', 'cancelled')).toEqual({
      ok: false,
      error: 'INVALID_TRANSITION',
    });
    expect(await repo.setBookingStatus('missing', 'confirmed')).toEqual({
      ok: false,
      error: 'NOT_FOUND',
    });
  });

  it('reports a taken slug at onboarding', async () => {
    const { repo } = createMockRepository();
    expect(await repo.checkSlug('admin')).toEqual({ ok: true, value: false });
    expect(await repo.completeOnboarding({ slug: 'admin', displayName: 'X' })).toEqual({
      ok: false,
      error: 'SLUG_UNAVAILABLE',
    });
  });

  it('reuses an existing client with the same phone for a manual booking', async () => {
    const { repo, snapshot } = createMockRepository();
    const before = snapshot().clients.length;
    const r = await repo.createManualBooking({
      client: { kind: 'new', name: 'Trần Bảo', phone: '+84912345678' },
      packageId: 'p1',
      packageName: 'Chân dung ngoài trời',
      durationMin: 120,
      totalVnd: 1_500_000,
      depositVnd: 450_000,
      paidVnd: 0,
      startsAt: '2027-01-05T02:00:00.000Z',
      endsAt: '2027-01-05T04:00:00.000Z',
    });
    expect(r.ok).toBe(true);
    expect(snapshot().clients).toHaveLength(before);
    expect(snapshot().bookings.at(-1)).toMatchObject({
      clientId: 'c1',
      status: 'awaiting_deposit',
    });
  });
});

describe('mock repository: rescheduleBooking (BF-07)', () => {
  it('keeps the duration, records the event, and refuses a clash', async () => {
    const { repo, snapshot } = createMockRepository();
    const target = snapshot().bookings.find((b) => b.id === 'l8n3r4');
    const blocker = snapshot().bookings.find((b) => b.id === 'm9p4s5');
    if (!target || !blocker) throw new Error('mock data missing');
    const duration = Date.parse(target.endsAt) - Date.parse(target.startsAt);

    expect(await repo.rescheduleBooking('l8n3r4', blocker.startsAt)).toEqual({
      ok: false,
      error: 'SLOT_TAKEN',
    });

    const newStart = new Date(Date.parse(target.startsAt) + 5 * 24 * 3600 * 1000).toISOString();
    expect((await repo.rescheduleBooking('l8n3r4', newStart)).ok).toBe(true);
    const moved = snapshot().bookings.find((b) => b.id === 'l8n3r4');
    expect(Date.parse(moved?.endsAt ?? '') - Date.parse(moved?.startsAt ?? '')).toBe(duration);
    expect(snapshot().events.at(-1)).toMatchObject({ bookingId: 'l8n3r4', kind: 'rescheduled' });
  });

  it('rejects closed or missing bookings', async () => {
    const { repo } = createMockRepository();
    expect(await repo.rescheduleBooking('q4s7v8', '2027-01-05T02:00:00.000Z')).toEqual({
      ok: false,
      error: 'INVALID_TRANSITION',
    });
    expect(await repo.rescheduleBooking('missing', '2027-01-05T02:00:00.000Z')).toEqual({
      ok: false,
      error: 'NOT_FOUND',
    });
  });
});

describe('mock repository: sửa/xoá khách (M8)', () => {
  it('updates a client but refuses a phone already used by another client', async () => {
    const { repo, snapshot } = createMockRepository();
    expect(
      await repo.updateClient({ id: 'c1', name: 'Trần Bảo', phone: '+84987654321', note: null }),
    ).toEqual({ ok: false, error: 'PHONE_TAKEN' });
    expect(
      (await repo.updateClient({ id: 'c1', name: 'Bảo', phone: '+84912345678', note: 'ghi chú' })).ok,
    ).toBe(true);
    expect(snapshot().clients.find((c) => c.id === 'c1')).toMatchObject({
      name: 'Bảo',
      privateNote: 'ghi chú',
    });
  });

  it('reports a phone that belongs to a deleted (hidden) client with its own error', async () => {
    const m = createMockRepository();
    m.replace({ bookings: [] });
    expect((await m.repo.deleteClient('c1')).ok).toBe(true);
    expect(
      await m.repo.updateClient({ id: 'c2', name: 'Lê Minh', phone: '+84912345678', note: null }),
    ).toEqual({ ok: false, error: 'PHONE_OF_DELETED_CLIENT' });
    // Tạo lịch mới với SĐT đó hồi sinh khách → SĐT đó thuộc khách còn sống (PHONE_TAKEN)
    const created = await m.repo.createManualBooking({
      client: { kind: 'new', name: 'Bảo mới', phone: '+84912345678' },
      packageId: 'p1',
      packageName: 'Gói',
      durationMin: 60,
      totalVnd: 1_000_000,
      depositVnd: 0,
      paidVnd: 0,
      startsAt: '2027-01-05T02:00:00.000Z',
      endsAt: '2027-01-05T03:00:00.000Z',
    });
    expect(created.ok).toBe(true);
    expect(
      await m.repo.updateClient({ id: 'c2', name: 'Lê Minh', phone: '+84912345678', note: null }),
    ).toEqual({ ok: false, error: 'PHONE_TAKEN' });
  });

  it('blocks deleting a client with unfinished bookings, allows it otherwise', async () => {
    const { repo, snapshot, replace } = createMockRepository();
    expect(await repo.deleteClient('c1')).toEqual({ ok: false, error: 'CLIENT_HAS_ACTIVE_BOOKING' });
    replace({ bookings: [] });
    expect((await repo.deleteClient('c1')).ok).toBe(true);
    expect(snapshot().clients.some((c) => c.id === 'c1')).toBe(false);
    expect(await repo.deleteClient('c1')).toEqual({ ok: false, error: 'NOT_FOUND' });
  });
});

describe('mock repository: đổi slug / xoá tài khoản (BF-12, BF-13)', () => {
  it('changes the slug once, then enforces the 30-day cooldown', async () => {
    const { repo, snapshot } = createMockRepository();
    expect(await repo.changeSlug('admin')).toEqual({ ok: false, error: 'SLUG_UNAVAILABLE' });
    expect((await repo.changeSlug('an-chup-anh')).ok).toBe(true);
    expect(snapshot().profile.slug).toBe('an-chup-anh');
    expect(snapshot().profile.slugChangedAt).not.toBeNull();
    expect(await repo.changeSlug('an-chup-anh-2')).toEqual({ ok: false, error: 'SLUG_COOLDOWN' });
  });

  it('BR-12: account deletion needs a recent confirmation', async () => {
    const { repo, setReauthRequired } = createMockRepository();
    setReauthRequired(true);
    expect(await repo.requestAccountDeletion()).toEqual({ ok: false, error: 'REAUTH_REQUIRED' });
    expect(
      await repo.updateBank({ bin: '970436', accountNo: '0123456789', accountName: 'NGUYEN AN' }),
    ).toEqual({ ok: false, error: 'REAUTH_REQUIRED' });
    setReauthRequired(false);
    expect((await repo.requestAccountDeletion()).ok).toBe(true);
  });

  it('BF-08: cancelling a paid booking needs a refund amount that is at most what was received', async () => {
    const { repo, snapshot } = createMockRepository();
    expect((await repo.setBookingStatus('k7m2q9', 'confirmed', { amountVnd: 400_000 })).ok).toBe(true);
    expect(await repo.setBookingStatus('k7m2q9', 'cancelled')).toEqual({ ok: false, error: 'VALIDATION' });
    expect(await repo.setBookingStatus('k7m2q9', 'cancelled', { refundVnd: 400_001 })).toEqual({
      ok: false,
      error: 'VALIDATION',
    });
    expect((await repo.setBookingStatus('k7m2q9', 'cancelled', { refundVnd: 100_000 })).ok).toBe(true);
    expect(snapshot().bookings.find((b) => b.id === 'k7m2q9')).toMatchObject({
      status: 'cancelled',
      paidVnd: 300_000,
    });
  });

  it('BF-04: rotating a booking token gives a new one', async () => {
    const { repo, snapshot } = createMockRepository();
    const before = snapshot().bookings.find((b) => b.id === 'k7m2q9')?.publicToken;
    const r = await repo.rotateBookingToken('k7m2q9');
    expect(r.ok && r.value.publicToken).not.toBe(before);
    expect(snapshot().bookings.find((b) => b.id === 'k7m2q9')?.publicToken).toBe(r.ok && r.value.publicToken);
    expect(await repo.rotateBookingToken('missing')).toEqual({ ok: false, error: 'NOT_FOUND' });
  });

  it('BF-04: cancelled/expired bookings cannot rotate their token (server rule)', async () => {
    const { repo, replace, snapshot } = createMockRepository();
    const b = snapshot().bookings.find((x) => x.id === 'k7m2q9');
    if (!b) throw new Error('seed');
    replace({ bookings: [{ ...b, status: 'cancelled' }] });
    expect(await repo.rotateBookingToken('k7m2q9')).toEqual({ ok: false, error: 'INVALID_TRANSITION' });
    replace({ bookings: [{ ...b, status: 'completed' }] });
    expect((await repo.rotateBookingToken('k7m2q9')).ok).toBe(true);
  });

  it('setAvailability rejects an invalid batch and keeps the old rules (atomic)', async () => {
    const { repo, snapshot } = createMockRepository();
    const before = snapshot().availability;
    expect(
      await repo.setAvailability([
        { weekday: 1, start: '09:00', end: '12:00' },
        { weekday: 1, start: '11:00', end: '14:00' },
      ]),
    ).toEqual({ ok: false, error: 'VALIDATION' });
    expect(await repo.setAvailability([{ weekday: 2, start: '10:00', end: '09:00' }])).toEqual({
      ok: false,
      error: 'VALIDATION',
    });
    expect(snapshot().availability).toEqual(before);
    expect((await repo.setAvailability([{ weekday: 2, start: '09:00', end: '12:00' }])).ok).toBe(true);
    expect(snapshot().availability).toEqual([{ weekday: 2, start: '09:00', end: '12:00' }]);
  });
});

describe('mock repository: gói gồm gì + tuỳ chọn thông báo (docs/28 §2.5, §2.16)', () => {
  it('saves includes with the package and lists categories', async () => {
    const { repo, snapshot } = createMockRepository();
    const includes = { categoryId: 1, photoCount: 30, locationCount: 1, deliveryDays: 7, extras: ['In 1 ảnh'] };
    expect((await repo.savePackage({ name: 'G', priceVnd: 1000, durationMin: 60, depositPercent: 30, includes })).ok).toBe(true);
    const data = snapshot();
    expect(data.packages.find((p) => p.name === 'G')?.includes).toEqual(includes);
    const cats = await repo.listCategories();
    expect(cats.ok && cats.value.length).toBeGreaterThan(0);
  });

  it('keeps the package (not deleting it) when archived and stores description/active', async () => {
    const { repo, snapshot } = createMockRepository();
    await repo.savePackage({ name: 'H', priceVnd: 1000, durationMin: 60, depositPercent: 30, description: 'Mô tả', active: true });
    const saved = snapshot().packages.find((p) => p.name === 'H');
    if (!saved) throw new Error('missing');
    expect(saved).toMatchObject({ description: 'Mô tả', active: true });
    await repo.savePackage({ id: saved.id, name: 'H', priceVnd: 1000, durationMin: 60, depositPercent: 30, active: false });
    expect(snapshot().packages.find((p) => p.id === saved.id)).toMatchObject({ active: false, description: 'Mô tả' });
    await repo.archivePackage(saved.id);
    expect(snapshot().packages.find((p) => p.id === saved.id)?.active).toBe(false);
  });

  it('toggles notify prefs independently', async () => {
    const { repo, snapshot } = createMockRepository();
    await repo.setNotifyPrefs({ notifyTomorrow: false });
    const data = snapshot();
    expect(data.profile.notifyTomorrow).toBe(false);
    expect(data.profile.notifyNewReviews).toBe(true);
  });
});

describe('mock repository: duyệt tay + Khám phá (BR-80..81, M14)', () => {
  const pending = (id: string, depositVnd = 450_000) => ({
    ...(createMockRepository().snapshot().bookings[0] as never as Record<string, unknown>),
    id,
    status: 'pending_confirmation',
    depositVnd,
  });

  it('BR-81: approve moves pending_confirmation → awaiting_deposit and logs awaiting_deposit (not confirmed)', async () => {
    const { repo, replace, snapshot } = createMockRepository();
    replace({ bookings: [pending('pc1') as never], events: [] });
    expect(await repo.approveBooking('pc1')).toEqual({ ok: true, value: undefined });
    expect(snapshot().bookings.find((b) => b.id === 'pc1')?.status).toBe('awaiting_deposit');
    expect(snapshot().events.map((e) => e.kind)).toEqual(['awaiting_deposit']);
  });

  it('approve only works on pending_confirmation', async () => {
    const { repo } = createMockRepository();
    expect(await repo.approveBooking('q4s7v8')).toEqual({ ok: false, error: 'INVALID_TRANSITION' });
  });

  it('setDiscovery goes live only with no blockers', async () => {
    const { repo } = createMockRepository();
    const on = await repo.setDiscovery(true);
    expect(on).toMatchObject({ ok: true, value: { enabled: true, state: 'paused', isListed: false } });
    const off = await repo.setDiscovery(false);
    expect(off).toMatchObject({ ok: true, value: { state: 'off' } });
  });
});
