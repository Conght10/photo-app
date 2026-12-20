import {
  customerGetBookingResultSchema,
  customerListSavedResultSchema,
  customerOkResultSchema,
  customerSaveResultSchema,
  markShootHappenedSchema,
  reviewContextSchema,
  savedIdsSchema,
  submitReviewResultSchema,
  webPublicReviewsSchema,
  type Database,
} from '@shotbook/shared';
import { z } from 'zod';
import { mapRating, NETWORK, parseRpcResult } from './customer-mappers';
import { get, type PublicApi } from './customer-public-web';
import { asIneligibleReason, type CustomerSocialRepository, type PublicReviewsPage } from './customer-social-types';
import type { CustomerResult } from './customer-types';

type RpcName = keyof Database['public']['Functions'];
type Call = <T>(
  fn: RpcName,
  args: Record<string, unknown>,
  parse: (data: unknown) => CustomerResult<T>,
) => Promise<CustomerResult<T>>;

export type SocialDeps = {
  call: Call;
  web: PublicApi;
  /** Có phiên (kể cả ẩn danh) → RPC `customer_get_reviews`; guest → API web. */
  hasSession: () => Promise<boolean>;
  /** Đường dẫn tương đối trong bucket `portfolio-public` → URL công khai. */
  mediaUrl: (path: string) => string;
};

const invalid: CustomerResult<never> = { ok: false, error: 'VALIDATION' };
const uuid = z.string().uuid();
const done = <T>(value: T): CustomerResult<T> => ({ ok: true, value });

/**
 * Lưu thợ · đánh giá · báo cáo qua RPC `customer_*` (migration 20261219000021/25). Đọc đánh giá công khai: API web
 * (guest) hoặc RPC `customer_get_reviews` (có phiên). Quyền viết/sửa do server quyết:
 * app chỉ chuyển tiếp `eligible`/`reason`/`editable`, không tự tính cửa sổ thời gian.
 */
function mapReviewsPage(v: z.infer<typeof webPublicReviewsSchema>): PublicReviewsPage {
  return {
    items: v.items.map((i) => ({
      id: i.id ?? null,
      authorDisplay: i.authorDisplay,
      shootMonth: i.shootMonth ?? null,
      rating: i.rating,
      body: i.body ?? '',
      reply: i.ownerReply ?? null,
    })),
    nextCursor: v.nextCursor == null ? null : String(v.nextCursor),
    rating: mapRating(v.summary ?? undefined),
  };
}

export function createSupabaseSocial(d: SocialDeps): CustomerSocialRepository & {
  getSavedIds(): Promise<CustomerResult<string[]>>;
} {
  const { call } = d;
  const ok = (fn: RpcName, args: Record<string, unknown>) =>
    call(fn, args, (r) => parseRpcResult(r, customerOkResultSchema, () => undefined));

  return {
    savePhotographer: (slug) =>
      call('customer_save_photographer', { p_slug: slug }, (r) =>
        parseRpcResult(r, customerSaveResultSchema, () => undefined),
      ),
    unsavePhotographer: (slug) => ok('customer_unsave_photographer', { p_slug: slug }),

    getSavedIds: () =>
      call('customer_get_saved_ids', {}, (r) => parseRpcResult(r, savedIdsSchema, (v) => v.slugs)),

    async listSaved({ cursor, limit } = {}) {
      let c: unknown = null;
      if (cursor) {
        try {
          c = JSON.parse(cursor);
        } catch {
          return invalid;
        }
      }
      return call(
        'customer_list_saved',
        { p_cursor: c, p_limit: Math.min(Math.max(limit ?? 20, 1), 20) },
        (r) =>
          parseRpcResult(r, customerListSavedResultSchema, (v) => ({
            items: v.items.map((i) => ({
              slug: i.slug,
              displayName: i.displayName,
              avatarUrl: i.avatar ? d.mediaUrl(`${i.avatar.mediaId}/w480.webp`) : null,
              coverUrl: i.cover ? d.mediaUrl(`${i.cover.mediaId}/w1080.webp`) : null,
              verified: i.verified ?? false,
              categoryName: i.categoryNames?.[0] ?? null,
              areaName: i.regions?.[0] ?? null,
              fromPriceVnd: i.minPriceVnd ?? null,
              rating: mapRating(i.rating),
            })),
            nextCursor: v.nextCursor ? JSON.stringify(v.nextCursor) : null,
          })),
      );
    },

    async getReviews({ slug, cursor, limit }) {
      void limit; // server cố định 10/trang
      const n = cursor ? Number(cursor) : 0;
      if (!Number.isInteger(n) || n < 0) return invalid;
      if (await d.hasSession()) {
        return call('customer_get_reviews', { p_slug: slug, p_cursor: n, p_limit: 10 }, (r) =>
          parseRpcResult(r, webPublicReviewsSchema, mapReviewsPage),
        );
      }
      const raw = await get(d.web, `/api/public/profile/${encodeURIComponent(slug)}/reviews?cursor=${n}`);
      if (!raw.ok) return raw;
      const p = webPublicReviewsSchema.safeParse(raw.value);
      if (!p.success) return NETWORK;
      return done(mapReviewsPage(p.data));
    },

    async getReviewContext(bookingId) {
      if (!uuid.safeParse(bookingId).success) return { ok: false, error: 'NOT_FOUND' };
      const [ctx, booking] = await Promise.all([
        call('customer_get_review_context', { p_booking_id: bookingId }, (r) =>
          parseRpcResult(r, reviewContextSchema, (v) => v),
        ),
        call('customer_get_booking', { p_booking_id: bookingId }, (r) =>
          parseRpcResult(r, customerGetBookingResultSchema, (v) => v.booking),
        ),
      ]);
      if (!ctx.ok) return ctx;
      if (!booking.ok) return booking;
      const b = booking.value;
      const ex = ctx.value.existing;
      return done({
        bookingId,
        photographer: { slug: b.photographer.slug, displayName: b.photographer.displayName },
        packageName: b.packageName,
        shotAt: b.startsAt,
        eligible: ctx.value.eligible,
        reason: asIneligibleReason(ctx.value.reason),
        deadline: ctx.value.deadline ?? null,
        existing: ex
          ? {
              id: ex.reviewId,
              rating: ex.rating,
              body: ex.body ?? '',
              status: ex.status,
              editableUntil: ex.editableUntil,
              canEdit: ex.editable,
              ownerReplied: ex.ownerReplied,
            }
          : null,
      });
    },

    submitReview: ({ bookingId, rating, body }) =>
      call(
        'customer_submit_review',
        { p_booking_id: bookingId, p_rating: rating, p_body: body ? body : null },
        (r) => parseRpcResult(r, submitReviewResultSchema, (v) => ({ reviewId: v.reviewId })),
      ),

    updateReview: ({ reviewId, rating, body }) =>
      call(
        'customer_update_review',
        { p_review_id: reviewId, p_rating: rating, p_body: body ? body : null },
        (r) => parseRpcResult(r, customerOkResultSchema.passthrough(), () => undefined),
      ),

    markShootHappened: (bookingId) =>
      call('customer_mark_shoot_happened', { p_booking_id: bookingId }, (r) =>
        parseRpcResult(r, markShootHappenedSchema, (v) => ({ reviewDeadline: v.reviewDeadline })),
      ),

    report({ target, reason, detail }) {
      const common = { p_reason: reason, p_detail: detail ? detail : null };
      return ok(
        'customer_report',
        target.type === 'photographer'
          ? { p_target_type: 'profile', p_slug: target.slug, ...common }
          : target.type === 'media'
            ? { p_target_type: 'media', p_target_id: target.mediaId, ...common }
            : { p_target_type: 'review', p_target_id: target.reviewId, ...common },
      );
    },
  };
}
