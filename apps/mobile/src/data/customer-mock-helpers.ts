import { TRUST_MIN_COMPLETED, TRUST_MIN_DISTINCT_OWNERS } from '@shotbook/shared';
import type { CustomerBooking, CustomerBookingListItem, CustomerMe } from './customer-types';

/** Lịch trong bộ nhớ mock: phần khách thấy + trường nội bộ server (không bao giờ trả ra). */
export type Stored = CustomerBooking & {
  slug: string;
  clientRequestId: string;
  trustLevelAtBooking: string;
  /** Nội bộ mock: thời điểm khách bấm "Đã chụp xong" (server giữ ở `shoot_marked_by_customer_at`). */
  shootMarkedAt?: string | null;
};

/** Bậc `new` chưa có buổi nào; các bậc khác coi như đã đủ điều kiện (mock). */
export const trustFor = (level: CustomerMe['trust']['level']): CustomerMe['trust'] => ({
  level,
  completedCount: level === 'new' ? 0 : TRUST_MIN_COMPLETED,
  distinctOwners: level === 'new' ? 0 : TRUST_MIN_DISTINCT_OWNERS,
  ...(level === 'new'
    ? {
        nextLevel: 'trusted' as const,
        progress: { completed: 0, distinctOwners: 0, accountDays: 0 },
      }
    : {}),
});

export const toItem = (b: Stored): CustomerBookingListItem => ({
  bookingId: b.bookingId,
  status: b.status,
  packageName: b.packageName,
  startsAt: b.startsAt,
  endsAt: b.endsAt,
  photographer: { slug: b.slug, displayName: b.photographer.displayName, avatarUrl: null },
  totalVnd: b.totalVnd,
  depositVnd: b.depositVnd,
  clientClaimedPaid: b.clientClaimedPaid,
  claimedPaidAt: b.claimedPaidAt,
  holdExpiresAt: b.holdExpiresAt,
  canReview: b.canReview,
  reviewed: b.reviewed,
});

/** `customer_get_booking`: bỏ trường nội bộ; SĐT/Zalo thợ chỉ khi lịch còn hiệu lực (D10). */
export function toDetail(b: Stored, now: Date): CustomerBooking {
  const { slug, clientRequestId, trustLevelAtBooking, shootMarkedAt, ...rest } = b;
  void [slug, clientRequestId, trustLevelAtBooking, shootMarkedAt];
  const contactVisible =
    b.status === 'awaiting_deposit' ||
    b.status === 'pending_confirmation' ||
    b.status === 'confirmed';
  const photographer = {
    slug: rest.photographer.slug,
    displayName: rest.photographer.displayName,
  };
  return {
    ...rest,
    serverNow: now.toISOString(),
    photographer: contactVisible ? rest.photographer : photographer,
  };
}
