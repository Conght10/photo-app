import { createMockCustomerRepository } from './customer-mock';
import { MOCK_SELF_SLUG, MOCK_SLUG } from './customer-mock-data';
import { createSupabaseCustomerRepository } from './customer-supabase';
import type { CustomerRepository } from './customer-types';

const NOW = new Date('2026-12-19T03:00:00.000Z');
const SLOT = '2026-12-21T01:00:00.000Z';

function setup() {
  let now = NOW;
  const mock = createMockCustomerRepository({ now: () => now });
  return { mock, repo: mock.repo, setNow: (iso: string) => (now = new Date(iso)) };
}

async function signedUp(repo: CustomerRepository) {
  await repo.ensureProfile({ displayName: 'Trần Thu Lan', phone: '+84912345678', termsVersion: 't' });
}

async function booked(repo: CustomerRepository): Promise<string> {
  const r = await repo.createBooking({
    slug: MOCK_SLUG,
    packageId: 'pk-portrait',
    startsAt: SLOT,
    contact: { name: 'Trần Thu Lan', phone: '+84912345678' },
    location: '',
    note: '',
    privacyVersion: 'privacy-2026-12',
    clientRequestId: 'req-1',
  });
  if (!r.ok) throw new Error('booking');
  return r.value.bookingId;
}

describe('save (customer_save_photographer)', () => {
  it('requires a profile, then saves idempotently and lists newest first', async () => {
    const { repo } = setup();
    expect(await repo.savePhotographer(MOCK_SLUG)).toMatchObject({ ok: false, error: 'ACCOUNT_REQUIRED' });
    await signedUp(repo);
    await repo.savePhotographer(MOCK_SLUG);
    await repo.savePhotographer(MOCK_SLUG);
    const list = await repo.listSaved();
    expect(list.ok && list.value.items.map((i) => i.slug)).toEqual([MOCK_SLUG]);
    const page = await repo.getPhotographerPage(MOCK_SLUG);
    expect(page.ok && page.value.saved).toBe(true);
    await repo.unsavePhotographer(MOCK_SLUG);
    const empty = await repo.listSaved();
    expect(empty.ok && empty.value.items).toEqual([]);
  });

  it('rejects own page and unknown slug', async () => {
    const { repo } = setup();
    await signedUp(repo);
    expect(await repo.savePhotographer(MOCK_SELF_SLUG)).toMatchObject({ error: 'FORBIDDEN' });
    expect(await repo.savePhotographer('khong-co')).toMatchObject({ error: 'NOT_FOUND' });
  });
});

describe('rating visibility (score only from 3 reviews)', () => {
  it('has no reviews by default, hides score at 2 and shows it at 3', async () => {
    const { repo, mock } = setup();
    const none = await repo.getReviews({ slug: MOCK_SLUG });
    expect(none.ok && none.value.rating).toEqual({ score: null, count: 0 });
    mock.seedReviews(MOCK_SLUG, [{ rating: 5 }, { rating: 4 }]);
    const two = await repo.getReviews({ slug: MOCK_SLUG });
    expect(two.ok && two.value.rating).toEqual({ score: null, count: 2 });
    mock.seedReviews(MOCK_SLUG, [{ rating: 3 }]);
    const three = await repo.getReviews({ slug: MOCK_SLUG });
    expect(three.ok && three.value.rating).toEqual({ score: 4, count: 3 });
  });
});

describe('review flow (mark shoot → submit → update)', () => {
  it('blocks marking before the shoot ends', async () => {
    const { repo, mock } = setup();
    await signedUp(repo);
    const id = await booked(repo);
    mock.setBookingStatus(id, 'confirmed');
    expect(await repo.markShootHappened(id)).toMatchObject({
      ok: false,
      error: 'INVALID_TRANSITION',
      detail: 'TOO_EARLY',
    });
  });

  it('mark → submit → duplicate rejected → update', async () => {
    const { repo, mock, setNow } = setup();
    await signedUp(repo);
    const id = await booked(repo);
    mock.setBookingStatus(id, 'confirmed');
    expect(await repo.submitReview({ bookingId: id, rating: 5, body: '' })).toMatchObject({
      error: 'INVALID_TRANSITION',
    });
    setNow('2026-12-21T05:00:00.000Z');
    expect(await repo.markShootHappened(id)).toMatchObject({ ok: true });
    const sub = await repo.submitReview({ bookingId: id, rating: 5, body: 'Rất tốt' });
    expect(sub.ok).toBe(true);
    expect(await repo.submitReview({ bookingId: id, rating: 4, body: '' })).toMatchObject({
      error: 'ALREADY_EXISTS',
    });
    const ctx = await repo.getReviewContext(id);
    expect(ctx.ok && ctx.value.existing?.rating).toBe(5);
    if (sub.ok) expect(await repo.updateReview({ reviewId: sub.value.reviewId, rating: 4, body: 'Ổn' })).toMatchObject({ ok: true });
    const list = await repo.getReviews({ slug: MOCK_SLUG });
    expect(list.ok && list.value.items[0]).toMatchObject({ rating: 4, authorName: 'Lan T.' });
  });

  it('rejects invalid rating and closed window', async () => {
    const { repo, mock, setNow } = setup();
    await signedUp(repo);
    const id = await booked(repo);
    mock.setBookingStatus(id, 'completed');
    expect(await repo.submitReview({ bookingId: id, rating: 0, body: '' })).toMatchObject({ error: 'VALIDATION' });
    setNow('2027-03-01T00:00:00.000Z');
    expect(await repo.submitReview({ bookingId: id, rating: 5, body: '' })).toMatchObject({
      error: 'FORBIDDEN',
      detail: 'WINDOW_CLOSED',
    });
    const ctx = await repo.getReviewContext(id);
    expect(ctx.ok && ctx.value.ineligibleReason).toBe('window_closed');
  });
});

describe('report (customer_report)', () => {
  it('accepts reports and rate-limits after 5', async () => {
    const { repo } = setup();
    await signedUp(repo);
    const input = { target: { type: 'photographer', slug: MOCK_SLUG } as const, reason: 'scam' as const, detail: '' };
    for (let i = 0; i < 5; i += 1) expect(await repo.report(input)).toMatchObject({ ok: true });
    expect(await repo.report(input)).toMatchObject({ ok: false, error: 'RATE_LIMITED' });
  });

  it('unknown targets are NOT_FOUND', async () => {
    const { repo } = setup();
    await signedUp(repo);
    expect(await repo.report({ target: { type: 'review', reviewId: 'x' }, reason: 'other', detail: '' })).toMatchObject({
      error: 'NOT_FOUND',
    });
  });
});

describe('supabase stubs', () => {
  it('return NETWORK / NOT_IMPLEMENTED until the backend is wired', async () => {
    const repo = createSupabaseCustomerRepository({} as never);
    expect(await repo.savePhotographer('a')).toEqual({ ok: false, error: 'NETWORK', detail: 'NOT_IMPLEMENTED' });
    expect(await repo.listSaved()).toMatchObject({ detail: 'NOT_IMPLEMENTED' });
  });
});
