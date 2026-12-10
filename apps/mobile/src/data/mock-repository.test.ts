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
