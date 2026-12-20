import type {
  CustomerSocialRepository,
  PublicReview,
  ReviewContext,
  ReviewIneligibleReason,
  ReviewRating,
  SavedPhotographer,
} from './customer-social-types';
import { MIN_REVIEWS_FOR_SCORE, REVIEW_BODY_MAX } from '@/lib/review-rules';
import type { Stored } from './customer-mock-helpers';
import type {
  CustomerFailure,
  CustomerMe,
  CustomerResult,
  PhotographerPage,
} from './customer-types';

const MAX_REPORTS = 5;
const MAX_PAGE = 20;
// Quy tắc MÔ PHỎNG server (docs/28 §2.11, §5.3) để mock trả dữ liệu đúng hình dạng; app thật không tính các số này.
const DAY_MS = 86_400_000;
const WRITE_DAYS = 30;
const MARK_AFTER_DAYS = 7;
const MARK_REVIEW_DAYS = 14;
const EDIT_DAYS = 7;

/** "Trần Thu Lan" → "Trần L." (họ + chữ cái đầu của tên) — server chốt `author_display` lúc viết; mock giả lập đúng như server. */
const authorDisplayOf = (fullName: string): string => {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  const last = parts[parts.length - 1] ?? '';
  return parts.length <= 1 ? last : `${parts[0]} ${last.charAt(0).toLocaleUpperCase('vi-VN')}.`;
};

const fail = (error: CustomerFailure['error'], extra: Omit<CustomerFailure, 'error'> = {}) =>
  ({ ok: false, error, ...extra }) as const;
const ok = <T>(value: T): CustomerResult<T> => ({ ok: true, value });

type StoredReview = Omit<PublicReview, 'id'> & {
  id: string;
  slug: string;
  bookingId: string | null;
  createdAt: string;
  status: 'published' | 'held' | 'hidden';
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
  const toPublic = ({ slug, bookingId, createdAt, status, ...review }: StoredReview): PublicReview => {
    void [slug, bookingId, createdAt, status];
    return review;
  };
  const booking = (id: string) => ctx.bookings().find((b) => b.bookingId === id);
  const fromPrice = (page: PhotographerPage) =>
    page.packages.reduce<number | null>(
      (min, p) => (min === null || p.priceVnd < min ? p.priceVnd : min),
      null,
    );

  /** Hạn viết = max(kết thúc + 30 ngày, ngày khách bấm + 14 ngày). */
  const eligibility = (
    b: Stored,
  ): { eligible: boolean; reason: ReviewIneligibleReason | null; deadline: string | null } => {
    const endsMs = Date.parse(b.endsAt);
    const marked = b.shootMarkedAt ? Date.parse(b.shootMarkedAt) : null;
    const deadlineMs = Math.max(
      endsMs + WRITE_DAYS * DAY_MS,
      marked === null ? 0 : marked + MARK_REVIEW_DAYS * DAY_MS,
    );
    const t = ctx.now().getTime();
    const done = b.status === 'completed' ? t > endsMs : b.status === 'confirmed' && marked !== null;
    const reason: ReviewIneligibleReason | null = reviews.some((r) => r.bookingId === b.bookingId)
      ? 'ALREADY_REVIEWED'
      : !done
        ? 'NOT_COMPLETED'
        : t > deadlineMs
          ? 'WINDOW_CLOSED'
          : null;
    return { eligible: reason === null, reason, deadline: new Date(deadlineMs).toISOString() };
  };
  const existingOf = (r: StoredReview): NonNullable<ReviewContext['existing']> => {
    const editableUntil = new Date(Date.parse(r.createdAt) + EDIT_DAYS * DAY_MS);
    return {
      id: r.id,
      rating: r.rating,
      body: r.body,
      status: r.status,
      editableUntil: editableUntil.toISOString(),
      canEdit: ctx.now() <= editableUntil && r.reply === null && r.status !== 'hidden',
      ownerReplied: r.reply !== null,
    };
  };
  /** Gắn cờ kiểu server (`canReview`, `reviewed`, `canMarkShoot`, `review`) lên lịch trước khi trả ra. */
  const decorate = (b: Stored) => {
    const mine = reviews.find((r) => r.bookingId === b.bookingId);
    b.canReview = eligibility(b).eligible;
    b.reviewed = mine !== undefined;
    const endsMs = Date.parse(b.endsAt);
    const t = ctx.now().getTime();
    b.canMarkShoot =
      b.status === 'confirmed' &&
      !b.shootMarkedAt &&
      t >= endsMs + MARK_AFTER_DAYS * DAY_MS &&
      t <= endsMs + WRITE_DAYS * DAY_MS;
    if (mine) {
      const e = existingOf(mine);
      b.review = {
        rating: mine.rating,
        body: mine.body || null,
        status: mine.status,
        editableUntil: e.editableUntil,
        ownerReplied: e.ownerReplied,
        canEdit: e.canEdit,
      };
    } else b.review = null;
  };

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
      for (const [slug] of [...saved].sort((a, b) => b[1].localeCompare(a[1]))) {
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
      const mine = reviews.find((r) => r.bookingId === bookingId);
      const el = eligibility(b);
      return ok({
        bookingId,
        photographer: { slug: b.slug, displayName: b.photographer.displayName },
        packageName: b.packageName,
        shotAt: b.startsAt,
        eligible: el.eligible,
        reason: el.reason,
        deadline: el.deadline,
        existing: mine ? existingOf(mine) : null,
      });
    },
    async submitReview({ bookingId, rating, body }) {
      const f = needProfile();
      if (f) return { ok: false, ...f };
      const b = booking(bookingId);
      if (!b) return fail('NOT_FOUND');
      if (!Number.isInteger(rating) || rating < 1 || rating > 5 || body.length > REVIEW_BODY_MAX)
        return fail('VALIDATION');
      const el = eligibility(b);
      if (!el.eligible) {
        if (el.reason === 'ALREADY_REVIEWED') return fail('ALREADY_EXISTS');
        if (el.reason === 'WINDOW_CLOSED') return fail('WINDOW_CLOSED');
        return fail('NOT_ELIGIBLE', { codes: [el.reason ?? 'NOT_COMPLETED'] });
      }
      seq += 1;
      const id = `mock-review-${seq}`;
      reviews.push({
        id,
        slug: b.slug,
        bookingId,
        authorDisplay: authorDisplayOf(ctx.profile()?.displayName ?? ''),
        shootMonth: b.startsAt.slice(0, 7),
        rating,
        body,
        reply: null,
        createdAt: ctx.now().toISOString(),
        status: 'published',
      });
      return ok({ reviewId: id });
    },
    async updateReview({ reviewId, rating, body }) {
      const f = needProfile();
      if (f) return { ok: false, ...f };
      const r = reviews.find((x) => x.id === reviewId && x.bookingId !== null);
      if (!r) return fail('NOT_FOUND');
      if (!Number.isInteger(rating) || rating < 1 || rating > 5 || body.length > REVIEW_BODY_MAX)
        return fail('VALIDATION');
      if (!existingOf(r).canEdit) return fail('WINDOW_CLOSED');
      r.rating = rating;
      r.body = body;
      return ok(undefined);
    },
    async markShootHappened(bookingId) {
      const f = needProfile();
      if (f) return { ok: false, ...f };
      const b = booking(bookingId);
      if (!b) return fail('NOT_FOUND');
      if (b.status !== 'confirmed') return fail('INVALID_TRANSITION');
      const endsMs = Date.parse(b.endsAt);
      const t = ctx.now().getTime();
      if (!b.shootMarkedAt) {
        const ready = endsMs + MARK_AFTER_DAYS * DAY_MS;
        if (t < ready) return fail('TOO_SOON', { retryAfterSec: Math.ceil((ready - t) / 1000) });
        if (t > endsMs + WRITE_DAYS * DAY_MS) return fail('WINDOW_CLOSED');
        b.shootMarkedAt = ctx.now().toISOString();
        decorate(b);
      }
      const marked = Date.parse(b.shootMarkedAt);
      const deadline = Math.max(endsMs + WRITE_DAYS * DAY_MS, marked + MARK_REVIEW_DAYS * DAY_MS);
      return ok({ reviewDeadline: new Date(deadline).toISOString() });
    },

    async report({ target, reason, detail }) {
      const f = needProfile();
      if (f) return { ok: false, ...f };
      if (detail.length > 500) return fail('VALIDATION');
      if (target.type === 'photographer') {
        if (!ctx.pageOf(target.slug)) return fail('NOT_FOUND');
      } else if (target.type === 'media') {
        if (!target.mediaId.startsWith('mock-media-')) return fail('NOT_FOUND');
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
    decorate,
    isSaved: (slug: string) => saved.has(slug),
    savedCount: () => saved.size,
    ownReviewCount: () => reviews.filter((r) => r.bookingId !== null).length,
    /** Test: chèn đánh giá của khách khác (mock không có đánh giá mẫu). */
    seed(slug: string, items: { rating: number; body?: string }[]) {
      for (const it of items) {
        seq += 1;
        reviews.push({
          id: `mock-review-${seq}`,
          slug,
          bookingId: null,
          authorDisplay: 'Lan P.',
          shootMonth: '2026-11',
          status: 'published',
          rating: it.rating,
          body: it.body ?? '',
          reply: null,
          createdAt: new Date(ctx.now().getTime() - seq * 1000).toISOString(),
        });
      }
    },
    /** Test: thợ trả lời đánh giá (khoá sửa phía khách). */
    replyAsOwner(reviewId: string, reply: string) {
      const r = reviews.find((x) => x.id === reviewId);
      if (r) r.reply = reply;
    },
    reset() {
      saved = new Map();
      reviews = [];
      reports = 0;
      seq = 0;
    },
  };
}
