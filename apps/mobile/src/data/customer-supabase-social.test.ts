import { createSupabaseSocial } from './customer-supabase-social';
import type { CustomerResult } from './customer-types';

const ID = '11111111-1111-4111-8111-111111111111';
const BID = '22222222-2222-4222-8222-222222222222';
const MEDIA = '33333333-3333-4333-8333-333333333333';

type Calls = { fn: string; args: Record<string, unknown> }[];

function setup(
  rpc: Record<string, unknown>,
  web: { status: number; body: unknown } = { status: 200, body: {} },
  session = false,
) {
  const calls: Calls = [];
  const urls: string[] = [];
  const social = createSupabaseSocial({
    call: async <T,>(fn: string, args: Record<string, unknown>, parse: (d: unknown) => CustomerResult<T>) => {
      calls.push({ fn, args });
      return parse(rpc[fn]);
    },
    web: {
      baseUrl: 'https://app.test',
      fetch: async (url) => {
        urls.push(url);
        return { status: web.status, json: async () => web.body };
      },
    },
    hasSession: async () => session,
    mediaUrl: (p) => `https://cdn.test/${p}`,
  });
  return { social, calls, urls };
}

describe('createSupabaseSocial', () => {
  it('maps list_saved: media ids → public URLs, rating only when the server sent avg', async () => {
    const { social } = setup({
      customer_list_saved: {
        ok: true,
        items: [
          { slug: 'a', displayName: 'A', cover: { mediaId: MEDIA }, avatar: { mediaId: MEDIA }, minPriceVnd: 1_000_000, rating: { count: 5, avg: 4.6 }, regions: ['Hà Nội'], categories: ['chan-dung'], categoryNames: ['Chân dung'] },
          { slug: 'b', displayName: 'B' },
        ],
        nextCursor: { at: '2026-12-19T00:00:00Z', o: ID },
      },
    });
    const r = await social.listSaved({ limit: 50 });
    if (!r.ok) throw new Error(r.error);
    expect(r.value.items[0]).toMatchObject({
      coverUrl: `https://cdn.test/${MEDIA}/w1080.webp`,
      avatarUrl: `https://cdn.test/${MEDIA}/w480.webp`,
      fromPriceVnd: 1_000_000,
      rating: { score: 4.6, count: 5 },
      areaName: 'Hà Nội',
      categoryName: 'Chân dung',
    });
    expect(r.value.items[1]?.rating).toEqual({ score: null, count: 0 });
    expect(JSON.parse(r.value.nextCursor ?? 'null')).toEqual({ at: '2026-12-19T00:00:00Z', o: ID });
  });

  it('reviews come from the web route with a numeric cursor; author display is the server value', async () => {
    const { social, urls } = setup(
      {},
      { status: 200, body: { items: [{ rating: 5, body: 'Tốt', authorDisplay: 'Lan P.', shootMonth: '2026-11' }], nextCursor: 10, summary: { count: 12, avg: 4.5 } } },
    );
    const r = await social.getReviews({ slug: 'minh-anh', cursor: '10' });
    if (!r.ok) throw new Error(r.error);
    expect(urls).toEqual(['https://app.test/api/public/profile/minh-anh/reviews?cursor=10']);
    expect(r.value).toMatchObject({ nextCursor: '10', rating: { score: 4.5, count: 12 } });
    expect(r.value.items[0]).toEqual({ id: null, authorDisplay: 'Lan P.', shootMonth: '2026-11', rating: 5, body: 'Tốt', reply: null });
    expect(await social.getReviews({ slug: 'x', cursor: 'abc' })).toMatchObject({ ok: false, error: 'VALIDATION' });
  });

  it('signed-in session reads reviews through customer_get_reviews and keeps the review id', async () => {
    const { social, calls, urls } = setup(
      { customer_get_reviews: { ok: true, items: [{ id: ID, rating: 4, authorDisplay: 'Lan P.' }], nextCursor: 10, summary: { count: 3, avg: 4.3 } } },
      undefined,
      true,
    );
    const r = await social.getReviews({ slug: 'minh-anh', cursor: '10' });
    if (!r.ok) throw new Error(r.error);
    expect(urls).toEqual([]);
    expect(calls).toEqual([{ fn: 'customer_get_reviews', args: { p_slug: 'minh-anh', p_cursor: 10, p_limit: 10 } }]);
    expect(r.value.items[0]).toMatchObject({ id: ID, rating: 4 });
    expect(r.value.nextCursor).toBe('10');
  });

  it('review context passes the server eligibility/editable flags through (no local window)', async () => {
    const booking = { ok: true, booking: { bookingId: BID, status: 'completed', serverNow: '2026-12-19T00:00:00Z', clientClaimedPaid: true, totalVnd: 1, depositVnd: 0, remainingVnd: 1, packageName: 'Gói', startsAt: '2026-12-01T00:00:00Z', endsAt: '2026-12-01T02:00:00Z', photographer: { slug: 's', displayName: 'Thợ' }, history: [] } };
    const { social } = setup({
      customer_get_review_context: { ok: true, eligible: false, reason: 'WINDOW_CLOSED', existing: { reviewId: ID, rating: 4, status: 'published', editableUntil: '2026-12-08T00:00:00Z', editable: false, ownerReplied: true } },
      customer_get_booking: booking,
    });
    const r = await social.getReviewContext(BID);
    if (!r.ok) throw new Error(r.error);
    expect(r.value).toMatchObject({ eligible: false, reason: 'WINDOW_CLOSED', packageName: 'Gói', photographer: { displayName: 'Thợ' } });
    expect(r.value.existing).toMatchObject({ canEdit: false, ownerReplied: true, body: '' });
  });

  it('sends the right arguments for report/submit and surfaces NOT_ELIGIBLE codes', async () => {
    const { social, calls } = setup({
      customer_report: { ok: true },
      customer_submit_review: { ok: false, error: 'NOT_ELIGIBLE', codes: ['SELF_REVIEW'] },
      customer_mark_shoot_happened: { ok: false, error: 'TOO_SOON', retryAfterSec: 30 },
    });
    await social.report({ target: { type: 'photographer', slug: 's' }, reason: 'scam', detail: '' });
    await social.report({ target: { type: 'review', reviewId: ID }, reason: 'fake_review', detail: 'x' });
    expect(calls[0]).toEqual({ fn: 'customer_report', args: { p_target_type: 'profile', p_slug: 's', p_reason: 'scam', p_detail: null } });
    expect(calls[1]?.args).toMatchObject({ p_target_type: 'review', p_target_id: ID, p_detail: 'x' });
    expect(await social.submitReview({ bookingId: BID, rating: 5, body: '' })).toEqual({ ok: false, error: 'NOT_ELIGIBLE', codes: ['SELF_REVIEW'] });
    expect(await social.markShootHappened(BID)).toMatchObject({ ok: false, error: 'TOO_SOON', retryAfterSec: 30 });
  });
});
