/**
 * Tích hợp F/G/I với Supabase local: lưu thợ → đánh giá (context → gửi → thợ trả lời → khách hết quyền sửa) → báo cáo →
 * xác minh (bắt đầu → tải ảnh → nộp → đọc). Chạy: xem `customer-repository.it.test.ts` (cần Docker để lùi giờ).
 * Mỗi lần chạy dùng slug/SĐT/email mới nên chạy lại được.
 */
import { createSupabaseCustomerRepository } from './customer-supabase';
import { createSupabaseOwnerReviewsRepository } from './owner-reviews-supabase';
import { createSupabaseRepository } from './supabase-repository';
import { backdateAccount, backdateCustomerProfile, itEnv, makeBookingCompleted, signInNewOwner } from './it-helpers';
import { createSupabaseVerificationRepository } from './verification-supabase';
import type { PreparedPhoto } from './portfolio-types';
import { addDays, epochToLocalDate, weekdayOf, zonedToEpoch } from '@shotbook/shared';

const run = itEnv.url && itEnv.anonKey ? describe : describe.skip;
const TZ = 'Asia/Ho_Chi_Minh';

function slotStart(): string {
  let date = addDays(epochToLocalDate(Date.now(), TZ), 4);
  while (weekdayOf(date) === 0) date = addDays(date, 1);
  return new Date(zonedToEpoch(date, 10 * 60, TZ)).toISOString();
}

// JPEG 1x1 hợp lệ (bản mã hoá lại giả lập: ở máy thật `preparePhoto` làm bước này).
const JPEG = Uint8Array.from(
  Buffer.from(
    '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=',
    'base64',
  ),
);
const fakePhoto = async (): Promise<PreparedPhoto> => ({
  uri: 'memory://x.jpg',
  mime: 'image/jpeg',
  width: 1,
  height: 1,
  byteLength: JPEG.byteLength,
  sha256: 'x',
  data: JPEG.buffer.slice(JPEG.byteOffset, JPEG.byteOffset + JPEG.byteLength) as ArrayBuffer,
});
const asset = { uri: 'memory://x.jpg', width: 1, height: 1 };

run('Saved · reviews · reports · verification (integration)', () => {
  it('save → list; completed booking → review → owner reply → customer locked; report; verification', async () => {
    // ---- thợ
    const ownerDb = await signInNewOwner('sv-own');
    const owner = createSupabaseRepository(ownerDb);
    const slug = `sv-${Date.now().toString(36)}`;
    expect((await owner.completeOnboarding({ slug, displayName: 'Thợ Social IT' })).ok).toBe(true);
    expect((await owner.createFirstPackage({ name: 'Chân dung', priceVnd: 1_500_000, durationMin: 120 })).ok).toBe(true);
    expect((await owner.updateBank({ bin: '970436', accountNo: '0123456789', accountName: 'THO IT' })).ok).toBe(true);
    const pkg = (await owner.load())?.packages[0];
    if (!pkg) throw new Error('package missing');

    // ---- khách
    const customerDb = await signInNewOwner('sv-cus');
    const repo = createSupabaseCustomerRepository(customerDb);
    const tail = String(Date.now() % 1_000_000).padStart(6, '0');
    const me = await repo.ensureProfile({ displayName: 'Trần Thu Lan', phone: `0904${tail}`, termsVersion: 'terms-2026-12' });
    if (!me.ok) throw new Error(me.error);
    backdateAccount(me.value.id);
    backdateCustomerProfile(me.value.id); // không dính 'NEW_ACCOUNT' → đánh giá hiện ngay (BR-70)

    // lưu thợ → trang có saved, danh sách có thợ, idempotent; bỏ lưu
    const before = await repo.getPhotographerPage(slug);
    expect(before.ok && before.value.saved).toBe(false);
    expect(before.ok && before.value.rating).toEqual({ score: null, count: 0 });
    expect(await repo.savePhotographer(slug)).toEqual({ ok: true, value: undefined });
    expect(await repo.savePhotographer(slug)).toEqual({ ok: true, value: undefined });
    expect(await repo.savePhotographer('khong-ton-tai-xyz')).toMatchObject({ ok: false, error: 'NOT_FOUND' });
    const page = await repo.getPhotographerPage(slug);
    expect(page.ok && page.value.saved).toBe(true);
    const saved = await repo.listSaved();
    expect(saved.ok && saved.value.items.map((i) => i.slug)).toEqual([slug]);
    expect(saved.ok && saved.value.items[0]).toMatchObject({ displayName: 'Thợ Social IT', fromPriceVnd: 1_500_000 });
    expect(await repo.unsavePhotographer(slug)).toEqual({ ok: true, value: undefined });
    const empty = await repo.listSaved();
    expect(empty.ok && empty.value.items).toEqual([]);
    // thợ tự lưu mình bị chặn
    expect(await createSupabaseCustomerRepository(ownerDb).savePhotographer(slug)).toMatchObject({ ok: false });

    // ---- lịch → đã chụp xong
    const created = await repo.createBooking({
      slug, packageId: pkg.id, startsAt: slotStart(), contact: {}, location: '', note: '',
      privacyVersion: 'privacy-2026-12', clientRequestId: crypto.randomUUID(),
    });
    if (!created.ok) throw new Error(created.error);
    const bookingId = created.value.bookingId;
    const notYet = await repo.getReviewContext(bookingId);
    expect(notYet.ok && notYet.value).toMatchObject({ eligible: false, reason: 'NOT_COMPLETED' });
    expect(await repo.submitReview({ bookingId, rating: 5, body: 'x' })).toMatchObject({ ok: false, error: 'NOT_ELIGIBLE', codes: ['NOT_COMPLETED'] });
    makeBookingCompleted(bookingId);

    const detail = await repo.getBooking(bookingId);
    expect(detail.ok && detail.value).toMatchObject({ status: 'completed', canReview: true, review: null });
    const ctx = await repo.getReviewContext(bookingId);
    if (!ctx.ok) throw new Error(ctx.error);
    expect(ctx.value).toMatchObject({ eligible: true, reason: null, existing: null, packageName: 'Chân dung', photographer: { slug } });
    expect(ctx.value.deadline).not.toBeNull();

    // gửi đánh giá (rating không hợp lệ bị chặn ở server)
    expect(await repo.submitReview({ bookingId, rating: 9, body: '' })).toMatchObject({ ok: false, error: 'VALIDATION' });
    const sub = await repo.submitReview({ bookingId, rating: 5, body: 'Chụp rất tự nhiên' });
    if (!sub.ok) throw new Error(sub.error);
    expect(await repo.submitReview({ bookingId, rating: 4, body: '' })).toMatchObject({ error: 'ALREADY_EXISTS' });
    const after = await repo.getBooking(bookingId);
    expect(after.ok && after.value).toMatchObject({ reviewed: true, review: { rating: 5, canEdit: true, ownerReplied: false } });
    // khách sửa được khi thợ chưa trả lời
    expect(await repo.updateReview({ reviewId: sub.value.reviewId, rating: 4, body: 'Ổn' })).toEqual({ ok: true, value: undefined });

    // ---- thợ thấy đánh giá, trả lời
    const ownerReviews = createSupabaseOwnerReviewsRepository(ownerDb);
    const list = await ownerReviews.list();
    if (!list.ok) throw new Error(list.error);
    expect(list.value.items).toEqual([
      expect.objectContaining({ id: sub.value.reviewId, authorName: 'Trần L.', rating: 4, body: 'Ổn', reply: null, status: 'published' }),
    ]);
    expect(list.value.items[0]?.shootMonth).toMatch(/^\d{4}-\d{2}$/);
    expect(list.value.count).toBe(1);
    expect(list.value.average).toBeNull(); // < 3 đánh giá
    expect(await ownerReviews.reply(sub.value.reviewId, 'Gọi 0903 123 456 nhé')).toMatchObject({ ok: false, error: 'VALIDATION', detail: 'CONTENT_REJECTED' });
    expect(await ownerReviews.reply(sub.value.reviewId, 'Cảm ơn bạn nhiều!')).toEqual({ ok: true, value: undefined });
    expect(await ownerReviews.reply(sub.value.reviewId, 'Lần hai')).toMatchObject({ ok: false, error: 'ALREADY_EXISTS' });

    // ---- khách hết quyền sửa
    const locked = await repo.getBooking(bookingId);
    expect(locked.ok && locked.value.review).toMatchObject({ canEdit: false, ownerReplied: true });
    expect(await repo.updateReview({ reviewId: sub.value.reviewId, rating: 1, body: '' })).toMatchObject({ ok: false, error: 'WINDOW_CLOSED' });
    const ctx2 = await repo.getReviewContext(bookingId);
    expect(ctx2.ok && ctx2.value.existing).toMatchObject({ canEdit: false, ownerReplied: true });
    const rated = await repo.getPhotographerPage(slug);
    expect(rated.ok && rated.value.rating).toEqual({ score: null, count: 1 });

    // ---- báo cáo
    const input = { target: { type: 'photographer', slug } as const, reason: 'inappropriate' as const, detail: 'IT' };
    expect(await repo.report(input)).toEqual({ ok: true, value: undefined });
    expect(await repo.report(input)).toMatchObject({ ok: false, error: 'ALREADY_EXISTS' });
    // id của đánh giá lấy từ danh sách công khai (customer_get_reviews) rồi báo cáo đúng đánh giá đó.
    const pub = await repo.getReviews({ slug });
    const listed = pub.ok ? pub.value.items.find((i) => i.id === sub.value.reviewId) : undefined;
    expect(listed?.id).toBe(sub.value.reviewId);
    expect(await repo.report({ target: { type: 'review', reviewId: sub.value.reviewId }, reason: 'scam' as never, detail: '' })).toMatchObject({ ok: false, error: 'VALIDATION' });
    expect(await repo.report({ target: { type: 'review', reviewId: sub.value.reviewId }, reason: 'spam', detail: '' })).toEqual({ ok: true, value: undefined });
    expect(await ownerReviews.report(sub.value.reviewId, 'harassment')).toEqual({ ok: true, value: undefined });
    expect(await ownerReviews.report(sub.value.reviewId, 'harassment')).toMatchObject({ ok: false, error: 'ALREADY_EXISTS' });

    // ---- xác minh
    const ver = createSupabaseVerificationRepository(ownerDb, { prepare: fakePhoto });
    const none = await ver.get();
    expect(none.ok && none.value).toMatchObject({ id: null, status: 'not_started' });
    const started = await ver.start();
    if (!started.ok) throw new Error(started.error);
    const vid = started.value.id;
    if (!vid) throw new Error('verification id missing');
    expect(started.value).toMatchObject({ status: 'draft', docFrontPath: null, selfiePath: null });
    expect(started.value.verificationCode).toMatch(/^[A-Z2-9]{6}$/);
    expect(await ver.start()).toMatchObject({ ok: false, error: 'ALREADY_EXISTS' });
    expect(await ver.submit(vid, 'Tho IT')).toMatchObject({ ok: false, error: 'NOT_ELIGIBLE', codes: ['FILE_FRONT', 'FILE_SELFIE'] });
    const front = await ver.uploadDocument(vid, 'doc_front', asset);
    expect(front.ok && front.value.path).toMatch(new RegExp(`/${vid}/front\\.jpg$`));
    expect(await ver.uploadDocument(vid, 'doc_front', asset)).toMatchObject({ ok: false, error: 'ALREADY_EXISTS' });
    expect((await ver.uploadDocument(vid, 'selfie', asset)).ok).toBe(true);
    // tệp của hồ sơ khác không tải được (policy theo `<uid>/<id>/`)
    expect(await ver.uploadDocument('00000000-0000-4000-8000-000000000000', 'selfie', asset)).toMatchObject({ ok: false });
    const draft = await ver.get();
    expect(draft.ok && draft.value).toMatchObject({ status: 'draft' });
    expect(draft.ok && draft.value.docFrontPath).not.toBeNull();
    expect(draft.ok && draft.value.selfiePath).not.toBeNull();
    expect(await ver.markTransfer(vid)).toMatchObject({ ok: false, error: 'INVALID_TRANSITION' });
    expect(await ver.submit(vid, 'Tho IT')).toEqual({ ok: true, value: undefined });
    expect(await ver.markTransfer(vid)).toEqual({ ok: true, value: undefined });
    const pending = await ver.get();
    expect(pending.ok && pending.value).toMatchObject({ id: vid, status: 'pending', transferClaimed: true });
  });
});
