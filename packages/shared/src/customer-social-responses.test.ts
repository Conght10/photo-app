import { describe, expect, it } from 'vitest';
import {
  customerFailureEnvelopeSchema,
  customerListSavedResultSchema,
  customerPhotographerPageResultSchema,
  webPublicReviewsSchema,
} from './index';

const U = '6f1c2d3e-4b5a-4c7d-8e9f-0a1b2c3d4e5f';

describe('customer social response schemas', () => {
  it('customer_list_saved accepts stripped items and keyset cursor', () => {
    const r = customerListSavedResultSchema.parse({
      ok: true,
      items: [{ slug: 'a', displayName: 'A', cover: { mediaId: U, width: 10 }, regions: ['Hà Nội'], categories: ['chan-dung'], categoryNames: ['Chân dung'] }],
      hasMore: true,
      nextCursor: { at: '2026-12-19T00:00:00Z', o: U },
    });
    expect(r.items[0]?.rating).toBeUndefined();
    expect(r.items[0]?.categoryNames).toEqual(['Chân dung']);
    expect(r.nextCursor?.o).toBe(U);
    expect(customerListSavedResultSchema.safeParse({ ok: true, items: [{ slug: 'a' }] }).success).toBe(false);
  });

  it('web reviews body keeps cursor as number and avg optional', () => {
    const r = webPublicReviewsSchema.parse({
      items: [{ rating: 5, authorDisplay: 'Lan P.', shootMonth: '2026-11' }],
      nextCursor: null,
      summary: { count: 1 },
    });
    expect(r.summary?.avg).toBeUndefined();
    expect(webPublicReviewsSchema.safeParse({ items: [{ rating: 9, authorDisplay: 'x' }] }).success).toBe(false);
  });

  it('customer_get_reviews result carries the review id and tolerates the ok flag', () => {
    const r = webPublicReviewsSchema.parse({
      ok: true,
      items: [{ id: U, rating: 4, authorDisplay: 'Lan P.' }],
      nextCursor: 10,
    });
    expect(r.items[0]?.id).toBe(U);
  });

  it('failure envelope carries NOT_ELIGIBLE codes; profile rating is additive', () => {
    expect(
      customerFailureEnvelopeSchema.parse({ ok: false, error: 'NOT_ELIGIBLE', codes: ['SELF_REVIEW'] }).codes,
    ).toEqual(['SELF_REVIEW']);
    const page = customerPhotographerPageResultSchema.safeParse({
      ok: true,
      profile: { slug: 's', displayName: 'S', timezone: 'Asia/Ho_Chi_Minh', holdHours: 6, minNoticeHours: 24, rating: { count: 2 } },
      packages: [],
    });
    expect(page.success && 'profile' in page.data && page.data.profile.rating).toEqual({ count: 2 });
  });
});
