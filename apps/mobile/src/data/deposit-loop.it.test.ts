/**
 * Vòng cọc trọn vẹn qua HTTP thật (BF-02 → BF-03 → BF-04): khách đặt lịch và báo đã chuyển
 * qua API web, thợ thấy ở "Cần xử lý" rồi xác nhận, trang của khách đổi trạng thái.
 * Cần Supabase local + web đang chạy với key test Turnstile:
 *   EXPO_PUBLIC_SUPABASE_URL=... EXPO_PUBLIC_SUPABASE_ANON_KEY=... WEB_URL=http://localhost:3310 \
 *   pnpm --filter @shotbook/mobile test:it
 */
import { addDays, epochToLocalDate } from '@shotbook/shared';
import { computeNeedsAction } from '@/lib/needs-action';
import { itEnv, signInNewOwner } from './it-helpers';
import { createSupabaseRepository } from './supabase-repository';

const run = itEnv.url && itEnv.anonKey && itEnv.webUrl ? describe : describe.skip;
const TZ = 'Asia/Ho_Chi_Minh';

type SlotsResponse = { days: { date: string; slots: string[] }[] };
type BookingView = {
  status: string;
  details: { clientClaimedPaid: boolean; payment: unknown } | null;
};

async function api<T>(path: string, init?: RequestInit): Promise<{ status: number; body: T }> {
  const res = await fetch(`${itEnv.webUrl}${path}`, init);
  return { status: res.status, body: (await res.json()) as T };
}

const post = (path: string, body?: unknown) =>
  api<Record<string, unknown>>(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

run('Deposit loop over HTTP (integration)', () => {
  it('client books and claims → owner sees it in needs-action → confirms → client sees confirmed', async () => {
    // Thợ mới: hồ sơ + gói + tài khoản nhận cọc
    const repo = createSupabaseRepository(await signInNewOwner('loop'));
    const slug = `loop-${Date.now().toString(36)}`;
    expect((await repo.completeOnboarding({ slug, displayName: 'Thợ Vòng Cọc' })).ok).toBe(true);
    expect(
      (await repo.createFirstPackage({ name: 'Chân dung', priceVnd: 1_000_000, durationMin: 60 }))
        .ok,
    ).toBe(true);
    expect(
      (await repo.updateBank({ bin: '970436', accountNo: '0123456789', accountName: 'THO VONG' }))
        .ok,
    ).toBe(true);
    const pkg = (await repo.load())?.packages[0];
    if (!pkg) throw new Error('package missing');

    // Khách: lấy giờ trống rồi đặt (BF-02)
    const today = epochToLocalDate(Date.now(), TZ);
    const slots = await api<SlotsResponse>(
      `/api/public/slots?slug=${slug}&packageId=${pkg.id}&from=${addDays(today, 2)}&to=${addDays(today, 9)}`,
    );
    expect(slots.status).toBe(200);
    const startsAt = slots.body.days.flatMap((d) => d.slots)[0];
    if (!startsAt) throw new Error('no free slot');

    const created = await post('/api/public/bookings', {
      slug,
      packageId: pkg.id,
      startsAt,
      client: { name: 'Khách Vòng Cọc', phone: '0903222444' },
      privacyAck: true,
      turnstileToken: 'XXXX.DUMMY.TOKEN.XXXX',
    });
    expect(created.status).toBe(201);
    const token = String(created.body.publicToken);

    let data = await repo.load();
    const booking = data?.bookings.find((b) => b.publicToken === token);
    if (!booking) throw new Error('owner cannot see the new booking');
    expect(booking).toMatchObject({ status: 'awaiting_deposit', depositVnd: 300_000 });
    expect(computeNeedsAction(data?.bookings ?? [], Date.now())).not.toContainEqual(
      expect.objectContaining({ reason: 'claimed' }),
    );

    // Khách báo đã chuyển (BF-03) → thợ thấy ở "Cần xử lý" đầu tiên
    expect((await post(`/api/public/bookings/${token}/claim-paid`)).status).toBe(200);
    data = await repo.load();
    expect(computeNeedsAction(data?.bookings ?? [], Date.now())[0]).toMatchObject({
      reason: 'claimed',
      booking: { id: booking.id },
    });
    const claimedView = await api<BookingView>(`/api/public/bookings/${token}`);
    expect(claimedView.body).toMatchObject({
      status: 'awaiting_deposit',
      details: { clientClaimedPaid: true },
    });

    // Thợ xác nhận (BF-04) → khách thấy "đã xác nhận", không còn thông tin chuyển khoản
    expect((await repo.setBookingStatus(booking.id, 'confirmed')).ok).toBe(true);
    const confirmedView = await api<BookingView>(`/api/public/bookings/${token}`);
    expect(confirmedView.body.status).toBe('confirmed');
    expect(confirmedView.body.details?.payment ?? null).toBeNull();

    data = await repo.load();
    expect(data?.bookings.find((b) => b.id === booking.id)).toMatchObject({
      status: 'confirmed',
      paidVnd: 300_000,
    });
    expect(computeNeedsAction(data?.bookings ?? [], Date.now())).toEqual([]);
  });
});
