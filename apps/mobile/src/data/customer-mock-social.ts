import type {
  CustomerSocialRepository,
  PublicReview,
  ReviewRating,
  SavedPhotographer,
} from './customer-social-types';
import { MIN_REVIEWS_FOR_SCORE, reviewWindowEndsAt, REVIEW_BODY_MAX, shortAuthorName } from '@/lib/review-rules';
import type { Stored } from './customer-mock-helpers';
import type {
  CustomerFailure,
  CustomerMe,
  CustomerResult,
  PhotographerPage,
} from './customer-types';

const MAX_REPORTS = 5;
const MAX_PAGE = 20;

const fail = (error: CustomerFailure['error'], extra: Omit<CustomerFailure, 'error'> = {}) =>
  ({ ok: false, error, ...extra }) as const;
const ok = <T>(value: T): CustomerResult<T> => ({ ok: true, value });

type StoredReview = PublicReview & {
  slug: string;
  bookingId: string | null;
  createdAt: string;
};

export type SocialMockContext = {
  now: () => Date;
  profile: () => CustomerMe | null;
  bookings: () => Stored[];
  pageOf: (slug: string) => PhotographerPage | null;
};

/**
 * Phần mock lưu thợ · đánh giá · báo cáo. Không có đánh giá nào sẵn: chỉ có thứ khách gửi qua `submitReview`
 * (hoặc `seed` trong test). Điểm trung bình tính từ chính các đánh giá đó, ẩn dưới ngưỡng 3.
 */
export function createSocialMock(ctx: SocialMockContext) {
  let saved = new Map<string, string>();
  let reviews: StoredReview[] = [];
  let reports = 0;
  let seq = 0;

  const ratingOf = (slug: string): ReviewRating => {
    const own = reviews.filter((r) => r.slug === slug);
    if (own.length === 0) return { score: null, count: 0 };
    const avg = own.reduce((sum, r) => sum + r.rating, 0) / own.length;
    return { score: own.length >= MIN_REVIEWS_FOR_SCORE ? avg : null, count: own.length };
  };
  const needProfile = (): CustomerFailure | null =>
    ctx.profile() ? null : { error: 'ACCOUNT_REQUIRED' };
  const toPublic = ({ slug, bookingId, createdAt, ...review }: StoredReview): PublicReview => {
    void [slug, bookingId, createdAt];
    return review;
  };
  const booking = (id: string) => ctx.bookings().find((b) => b.bookingId === id);
  const fromPrice = (page: PhotographerPage) =>
    page.packages.reduce<number | null>(
      (min, p) => (min === null || p.priceVnd < min ? p.priceVnd : min),
      null,
    );

  const repo: CustomerSocialRepository = {
    async savePhotographer(slug) {
      const f = needProfile();
      if (f) return { ok: false, ...f };
      const page = ctx.pageOf(slug);
      if (!page) return fail('NOT_FOUND');
      if (page.isSelf) return fail('FORBIDDEN');
      if (!saved.has(slug)) saved.set(slug, ctx.now().toISOString());
      return ok(undefined);
    },
    async unsavePhotographer(slug) {
      const f = needProfile();
      if (f) return { ok: false, ...f };
      saved.delete(slug);
      return ok(undefined);
    },
    async listSaved({ limit = MAX_PAGE } = {}) {
      const f = needProfile();
      if (f) return { ok: false, ...f };
      const items: SavedPhotographer[] = [];
      for (const [slug, savedAt] of [...saved].sort((a, b) => b[1].localeCompare(a[1]))) {
        const page = ctx.pageOf(slug);
        if (!page) continue;
        items.push({
          slug,
          displayName: page.displayName,
          avatarUrl: page.avatarUrl,
          coverUrl: page.coverUrl,
          verified: page.verified,
          categoryName: page.categories[0]?.name ?? null,
          areaName: page.regions[0]?.name ?? null,
          fromPriceVnd: fromPrice(page),
          rating: ratingOf(slug),
          savedAt,
        });
      }
      return ok({ items: items.slice(0, Math.min(limit, MAX_PAGE)), nextCursor: null });
    },

    async getReviews({ slug, limit = MAX_PAGE }) {
      if (!ctx.pageOf(slug)) return fail('NOT_FOUND');
      const items = reviews
        .filter((r) => r.slug === slug)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, Math.min(limit, MAX_PAGE))
        .map(toPublic);
      return ok({ items, nextCursor: null, rating: ratingOf(slug) });
    },
    async getReviewContext(bookingId) {
      const f = needProfile();
      if (f) return { ok: false, ...f };
      const b = booking(bookingId);
      if (!b) return fail('NOT_FOUND');
      const windowEnd = reviewWindowEndsAt(b.endsAt);
      const mine = reviews.find((r) => r.bookingId === bookingId);
      const marked = b.status === 'completed' || b.canReview;
      const open = ctx.now().getTime() <= windowEnd;
      return ok({
        bookingId,
        photographer: { slug: b.slug, displayName: b.photographer.displayName },
        packageName: b.packageName,
        shotAt: b.startsAt,
        windowEndsAt: new Date(windowEnd).toISOString(),
        eligible: marked && open && !mine,
        ineligibleReason: !marked ? 'not_completed' : !open ? 'window_closed' : null,
        existing: mine ? { id: mine.id, rating: mine.rating, body: mine.body, canEdit: open } : null,
      });
    },
    async submitReview({ bookingId, rating, body }) {
      const f = needProfile();
      if (f) return { ok: false, ...f };
      const b = booking(bookingId);
      if (!b) return fail('NOT_FOUND');
      if (!Number.isInteger(rating) || rating < 1 || rating > 5 || body.length > REVIEW_BODY_MAX)
        return fail('VALIDATION');
      if (reviews.some((r) => r.bookingId === bookingId)) return fail('ALREADY_EXISTS');
      if (b.status !== 'completed' && !b.canReview)
        return fail('INVALID_TRANSITION', { detail: 'NOT_ELIGIBLE' });
      if (ctx.now().getTime() > reviewWindowEndsAt(b.endsAt))
        return fail('FORBIDDEN', { detail: 'WINDOW_CLOSED' });
      seq += 1;
      const id = `mock-review-${seq}`;
      reviews.push({
        id,
        slug: b.slug,
        bookingId,
        authorName: shortAuthorName(ctx.profile()?.displayName ?? ''),
        shotAt: b.startsAt,
        rating,
        body,
        reply: null,
        createdAt: ctx.now().toISOString(),
      });
      b.reviewed = true;
      return ok({ reviewId: id });
    },
    async updateReview({ reviewId, rating, body }) {
      const f = needProfile();
      if (f) return { ok: false, ...f };
      const r = reviews.find((x) => x.id === reviewId && x.bookingId !== null);
      const b = r?.bookingId ? booking(r.bookingId) : undefined;
      if (!r || !b) return fail('NOT_FOUND');
      if (!Number.isInteger(rating) || rating < 1 || rating > 5 || body.length > REVIEW_BODY_MAX)
        return fail('VALIDATION');
      if (ctx.now().getTime() > reviewWindowEndsAt(b.endsAt))
        return fail('FORBIDDEN', { detail: 'WINDOW_CLOSED' });
      r.rating = rating;
      r.body = body;
      return ok(undefined);
    },
    async markShootHappened(bookingId) {
      const f = needProfile();
      if (f) return { ok: false, ...f };
      const b = booking(bookingId);
      if (!b) return fail('NOT_FOUND');
      const t = ctx.now().getTime();
      if (b.status !== 'confirmed' && b.status !== 'completed')
        return fail('INVALID_TRANSITION');
      if (Date.parse(b.endsAt) > t) return fail('INVALID_TRANSITION', { detail: 'TOO_EARLY' });
      b.shootMarkedAt ??= ctx.now().toISOString();
      b.canReview = true;
      return ok({ canReview: true });
    },

    async report({ target, reason, detail }) {
      const f = needProfile();
      if (f) return { ok: false, ...f };
      if (detail.length > 500) return fail('VALIDATION');
      if (target.type === 'photographer') {
        if (!ctx.pageOf(target.slug)) return fail('NOT_FOUND');
      } else if (!reviews.some((r) => r.id === target.reviewId)) return fail('NOT_FOUND');
      if (reports >= MAX_REPORTS) return fail('RATE_LIMITED', { retryAfterSec: 86_400 });
      void reason;
      reports += 1;
      return ok(undefined);
    },
  };

  return {
    repo,
    ratingOf,
    isSaved: (slug: string) => saved.has(slug),
    /** Test: chèn đánh giá của khách khác (mock không có đánh giá mẫu). */
    seed(slug: string, items: { rating: number; body?: string }[]) {
      for (const it of items) {
        seq += 1;
        reviews.push({
          id: `mock-review-${seq}`,
          slug,
          bookingId: null,
          authorName: 'Lan P.',
          shotAt: '2026-11-15T03:00:00.000Z',
          rating: it.rating,
          body: it.body ?? '',
          reply: null,
          createdAt: new Date(ctx.now().getTime() - seq * 1000).toISOString(),
        });
      }
    },
    reset() {
      saved = new Map();
      reviews = [];
      reports = 0;
      seq = 0;
    },
  };
}
