import { z } from 'zod';

/**
 * Kết quả RPC vòng đời tài khoản khách (docs/28 §5.3, §8; migration 20261220000002).
 * Khoá vắng vì SQL dùng `jsonb_strip_nulls` ở chỗ có thể null.
 */

/** `customer_get_deletion_preview` — màn K10 cảnh báo trước khi xác thực lại. */
export const customerDeletionPreviewSchema = z.object({
  ok: z.literal(true),
  upcoming: z.object({
    awaitingDeposit: z.number().int().nonnegative(),
    pendingConfirmation: z.number().int().nonnegative(),
    confirmed: z.number().int().nonnegative(),
  }),
  reviewCount: z.number().int().nonnegative(),
  savedCount: z.number().int().nonnegative(),
  /** `true` khi còn lịch `confirmed` chưa diễn ra → `customer_request_account_deletion` trả `ACTIVE_BOOKINGS`. */
  blockedByActiveBookings: z.boolean(),
  /** Người dùng hai vai trò: xoá tài khoản khách KHÔNG xoá hồ sơ thợ/đăng nhập (§8.2). */
  isOwner: z.boolean(),
});
export type CustomerDeletionPreview = z.infer<typeof customerDeletionPreviewSchema>;

/** `customer_request_account_deletion(p_keep_reviews)` thành công. */
export const customerDeletionResultSchema = z.object({ ok: z.literal(true) });

const photographerRef = z.object({ slug: z.string(), displayName: z.string() });
const iso = z.string();

/** `customer_export_my_data` — JSON trả trực tiếp, trần 1 MiB / 1.000 dòng mỗi nhóm (`truncated`). */
export const customerExportSchema = z.object({
  ok: z.literal(true),
  exportedAt: iso,
  truncated: z.boolean(),
  data: z.object({
    profile: z.object({
      displayName: z.string(),
      phone: z.string().optional(),
      termsVersion: z.string(),
      acceptedTermsAt: iso,
      createdAt: iso,
      notifyShootReminders: z.boolean(),
      notifyReviewPrompts: z.boolean(),
    }),
    bookings: z.array(
      z.object({
        id: z.string().uuid(),
        status: z.string(),
        packageName: z.string(),
        startsAt: iso,
        endsAt: iso,
        totalVnd: z.number().int(),
        depositVnd: z.number().int(),
        location: z.string().optional(),
        note: z.string().optional(),
        cancelReason: z.string().optional(),
        createdAt: iso,
        confirmedAt: iso.optional(),
        completedAt: iso.optional(),
        photographer: photographerRef,
      }),
    ),
    reviews: z.array(
      z.object({
        id: z.string().uuid(),
        rating: z.number().int(),
        body: z.string().optional(),
        status: z.string(),
        createdAt: iso,
        ownerReply: z.string().optional(),
        photographer: photographerRef,
      }),
    ),
    saved: z.array(z.object({ createdAt: iso, photographer: photographerRef })),
  }),
});
export type CustomerExport = z.infer<typeof customerExportSchema>;
