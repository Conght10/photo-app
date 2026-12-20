import {
  CUSTOMER_MIN_ACCOUNT_AGE_MINUTES,
  HOLD_LIMIT_PER_ACCOUNT,
  TRUST_HOLD_LIMIT_NEW,
  computeSlots,
  epochToLocalDate,
  forcesApproval,
  type BookingStatus,
  type LocalDate,
} from '@shotbook/shared';
import {
  MOCK_SELF_SLUG,
  MOCK_SLUG,
  mockBank,
  mockPhotographerPage,
  mockRules,
} from './customer-mock-data';
import { toDetail, toItem, trustFor, type Stored } from './customer-mock-helpers';
import { createSocialMock } from './customer-mock-social';
import { createDiscoveryMock } from './customer-mock-discovery';
import type {
  CustomerFailure,
  CustomerMe,
  CustomerRepository,
  CustomerResult,
  PhotographerPage,
} from './customer-types';

const HOUR = 3_600_000;
const MIN_ACCOUNT_AGE_MS = CUSTOMER_MIN_ACCOUNT_AGE_MINUTES * 60_000;

const fail = (error: CustomerFailure['error'], extra: Omit<CustomerFailure, 'error'> = {}) =>
  ({ ok: false, error, ...extra }) as const;
const ok = <T>(value: T): CustomerResult<T> => ({ ok: true, value });

export type CustomerMockOptions = {
  now?: () => Date;
  /** Bậc ban đầu của tài khoản khi tạo hồ sơ (mặc định `new`, BR-75). */
  initialTrust?: CustomerMe['trust']['level'];
  /** Mô phỏng tài khoản vừa tạo < 10 phút (RATE_LIMITED). Mặc định tắt. */
  enforceAccountAge?: boolean;
};

/**
 * Bản giả lập `CustomerRepository` (mock). Mô phỏng các luật server cần cho UI: tiền tính lại từ gói (BR-01),
 * trùng giờ, đặt trước tối thiểu, giới hạn lịch chờ (D7/D21), bậc Mới → chờ thợ duyệt (BR-75), chống giữ trùng
 * bằng `clientRequestId`, SĐT thợ chỉ khi lịch còn hiệu lực (D10). Không có đồng hồ thật: `now` truyền vào.
 */
export function createMockCustomerRepository(opts: CustomerMockOptions = {}) {
  const now = opts.now ?? (() => new Date());
  let profile: CustomerMe | null = null;
  let createdAt = 0;
  let bookings: Stored[] = [];
  let devices = new Set<string>();
  let seq = 0;
  const expireHolds = () => {
    const t = now().getTime();
    for (const b of bookings) {
      if (b.status === 'awaiting_deposit' && b.holdExpiresAt && Date.parse(b.holdExpiresAt) <= t) {
        b.status = 'expired';
        b.depositCode = null;
      }
      social.decorate(b);
    }
  };
  const needProfile = (): CustomerFailure | null =>
    profile ? null : { error: 'ACCOUNT_REQUIRED' };
  const pageOf = (slug: string): PhotographerPage | null =>
    slug === MOCK_SLUG || slug === MOCK_SELF_SLUG ? mockPhotographerPage(slug) : null;
  const social = createSocialMock({
    now,
    profile: () => profile,
    bookings: () => bookings,
    pageOf,
  });

  const discovery = createDiscoveryMock({
    now,
    hasProfile: () => profile !== null,
    isOwner: () => profile?.isOwner ?? false,
    bookings: () => bookings,
    isSaved: social.isSaved,
    savedCount: social.savedCount,
    reviewCount: social.ownReviewCount,
    onDeleted: () => {
      profile = null;
      bookings = [];
    },
  });

  const repo: CustomerRepository = {
    ...social.repo,
    ...discovery.repo,
    async ensureProfile(input) {
      if (!profile) {
        if (input.phone !== null && !/^\+\d{8,15}$/.test(input.phone)) return fail('VALIDATION');
        createdAt = now().getTime();
        profile = {
          id: 'mock-customer',
          displayName: input.displayName,
          phone: input.phone,
          email: 'khach@example.com',
          isOwner: false,
          pendingDeletion: false,
          notifyShootReminders: true,
          notifyReviewPrompts: true,
          trust: trustFor(opts.initialTrust ?? 'new'),
        };
      }
      return ok({ ...profile });
    },
    async getMe() {
      const f = needProfile();
      return f ? { ok: false, ...f } : ok({ ...(profile as CustomerMe) });
    },
    async updateProfile(patch) {
      const f = needProfile();
      if (f || !profile) return { ok: false, ...(f as CustomerFailure) };
      if (patch.phone !== undefined && patch.phone !== null && !/^\+\d{8,15}$/.test(patch.phone))
        return fail('VALIDATION');
      profile = { ...profile, ...patch };
      return ok({ ...profile });
    },

    async getPhotographerPage(slug) {
      const page = pageOf(slug);
      return page
        ? ok({ ...page, rating: social.ratingOf(slug), saved: social.isSaved(slug) })
        : fail('NOT_FOUND');
    },
    async getSlots({ slug, packageId, from, to }) {
      const page = pageOf(slug);
      const pkg = page?.packages.find((p) => p.id === packageId);
      if (!page || !pkg) return fail('NOT_FOUND');
      expireHolds();
      const busy = bookings
        .filter(
          (b) =>
            b.slug === slug &&
            ['awaiting_deposit', 'pending_confirmation', 'confirmed'].includes(b.status),
        )
        .map((b) => ({ startsAt: new Date(b.startsAt), endsAt: new Date(b.endsAt) }));
      const slots = computeSlots({
        timeZone: page.timezone,
        rules: mockRules,
        timeOff: [],
        busy,
        durationMin: pkg.durationMin,
        bufferMin: 0,
        minNoticeHours: page.minNoticeHours ?? 0,
        now: now(),
        fromDate: from,
        toDate: to,
      });
      const workingDays = new Set(mockRules.map((r) => r.weekday));
      const daysOff: LocalDate[] = Object.keys(slots).filter((d) => {
        const wd = new Date(`${d}T00:00:00Z`).getUTCDay();
        return !workingDays.has(wd);
      });
      return ok({ timeZone: page.timezone, slots, daysOff });
    },

    async createBooking(input) {
      const f = needProfile();
      if (f || !profile) return { ok: false, ...(f as CustomerFailure) };
      expireHolds();
      const dup = bookings.find((b) => b.clientRequestId === input.clientRequestId);
      if (dup)
        return ok({
          bookingId: dup.bookingId,
          status: dup.status,
          holdExpiresAt: dup.holdExpiresAt,
          serverNow: now().toISOString(),
        });
      const page = pageOf(input.slug);
      const pkg = page?.packages.find((p) => p.id === input.packageId);
      if (!page || !pkg) return fail('NOT_FOUND');
      if (page.isSelf) return fail('FORBIDDEN');
      const phone = input.contact.phone ?? profile.phone;
      if (!phone) return fail('VALIDATION', { detail: 'PHONE_REQUIRED' });
      if (opts.enforceAccountAge && now().getTime() - createdAt < MIN_ACCOUNT_AGE_MS)
        return fail('RATE_LIMITED', { retryAfterSec: 600 });

      const start = Date.parse(input.startsAt);
      const end = start + pkg.durationMin * 60_000;
      if (start < now().getTime() + (page.minNoticeHours ?? 0) * HOUR) return fail('TOO_SOON');
      if (start > now().getTime() + 180 * 24 * HOUR) return fail('TOO_FAR');
      const date = epochToLocalDate(start, page.timezone);
      const free = await repo.getSlots({
        slug: input.slug,
        packageId: input.packageId,
        from: date,
        to: date,
      });
      if (!free.ok) return free;
      if (!(free.value.slots[date] ?? []).includes(new Date(start).toISOString()))
        return fail('SLOT_TAKEN');

      const level = profile.trust.level;
      const restricted = forcesApproval(level);
      const holds = bookings.filter((b) => b.status === 'awaiting_deposit');
      const pending = bookings.filter((b) => b.status === 'pending_confirmation');
      const sameOwner = holds.find((b) => b.slug === input.slug);
      if (sameOwner)
        return fail('HOLD_LIMIT', { scope: 'per_owner', existingBookingId: sameOwner.bookingId });
      const limit = restricted ? TRUST_HOLD_LIMIT_NEW : HOLD_LIMIT_PER_ACCOUNT;
      const counted = restricted ? [...holds, ...pending] : holds;
      if (counted.length >= limit)
        return fail('HOLD_LIMIT', {
          scope: level === 'restricted' ? 'restricted' : 'per_account',
          ...(counted[0] ? { existingBookingId: counted[0].bookingId } : {}),
        });

      const packageApproval = pkg.depositVnd > 0 && !restricted && pkg.requiresApproval === true;
      const direct = pkg.depositVnd > 0 && !restricted && !packageApproval;
      const status: BookingStatus = direct ? 'awaiting_deposit' : 'pending_confirmation';
      const approvalKind = restricted ? 'trust_tier' : packageApproval ? 'package' : null;
      const holdExpiresAt = direct
        ? new Date(now().getTime() + (page.holdHours ?? 0) * HOUR).toISOString()
        : null;
      seq += 1;
      const id = `mock-booking-${seq}`;
      bookings.push({
        bookingId: id,
        slug: input.slug,
        clientRequestId: input.clientRequestId,
        trustLevelAtBooking: level,
        status,
        approvalKind,
        serverNow: now().toISOString(),
        clientClaimedPaid: false,
        claimedPaidAt: null,
        totalVnd: pkg.priceVnd,
        depositVnd: pkg.depositVnd,
        remainingVnd: pkg.priceVnd - pkg.depositVnd,
        depositCode: direct ? `SBK7M2${'23456789'[seq % 8]}Q` : null,
        startsAt: new Date(start).toISOString(),
        endsAt: new Date(end).toISOString(),
        packageName: pkg.name,
        includes: pkg.includes,
        location: input.location || null,
        note: input.note || null,
        cancelPolicy: page.cancelPolicy,
        holdExpiresAt,
        photographer: {
          slug: input.slug,
          displayName: page.displayName,
          phone: '+84901234567',
        },
        events: [{ at: now().toISOString(), kind: 'held' }],
        canReview: false,
        reviewed: false,
        canMarkShoot: false,
        review: null,
      });
      return ok({ bookingId: id, status, holdExpiresAt, serverNow: now().toISOString() });
    },
    async getBookingPayment(bookingId) {
      const f = needProfile();
      if (f) return { ok: false, ...f };
      expireHolds();
      const b = bookings.find((x) => x.bookingId === bookingId);
      if (!b || b.depositVnd <= 0) return fail('NOT_FOUND');
      if (b.status !== 'awaiting_deposit' || !b.holdExpiresAt || !b.depositCode)
        return fail('INVALID_TRANSITION');
      return ok({
        payment: { ...mockBank },
        depositVnd: b.depositVnd,
        depositCode: b.depositCode,
        holdExpiresAt: b.holdExpiresAt,
        serverNow: now().toISOString(),
        clientClaimedPaid: b.clientClaimedPaid,
      });
    },
    async claimPaid(bookingId) {
      const f = needProfile();
      if (f) return { ok: false, ...f };
      expireHolds();
      const b = bookings.find((x) => x.bookingId === bookingId);
      if (!b) return fail('NOT_FOUND');
      if (b.status !== 'awaiting_deposit') return fail('INVALID_TRANSITION');
      if (!b.clientClaimedPaid) {
        b.clientClaimedPaid = true;
        b.claimedPaidAt = now().toISOString();
        b.events.push({ at: b.claimedPaidAt, kind: 'claimed_paid' });
        // BR-08: gia hạn 24 giờ một lần; `status` không đổi.
        b.holdExpiresAt = new Date(
          Math.max(Date.parse(b.holdExpiresAt ?? ''), now().getTime() + 24 * HOUR),
        ).toISOString();
      }
      return ok({ holdExpiresAt: b.holdExpiresAt });
    },
    async listBookings({ scope, limit = 20 }) {
      const f = needProfile();
      if (f) return { ok: false, ...f };
      expireHolds();
      const t = now().getTime();
      const upcoming = (b: Stored) =>
        ['awaiting_deposit', 'pending_confirmation'].includes(b.status) ||
        (b.status === 'confirmed' && Date.parse(b.endsAt) > t);
      const rows = bookings.filter((b) => (scope === 'upcoming' ? upcoming(b) : !upcoming(b)));
      rows.sort((a, b) =>
        scope === 'upcoming'
          ? Date.parse(a.startsAt) - Date.parse(b.startsAt)
          : Date.parse(b.startsAt) - Date.parse(a.startsAt),
      );
      return ok({ items: rows.slice(0, Math.min(limit, 20)).map(toItem), nextCursor: null });
    },
    async getBooking(bookingId) {
      const f = needProfile();
      if (f) return { ok: false, ...f };
      expireHolds();
      const b = bookings.find((x) => x.bookingId === bookingId);
      return b ? ok(toDetail(b, now())) : fail('NOT_FOUND');
    },
    async registerDevice(token) {
      const f = needProfile();
      if (f) return { ok: false, ...f };
      if (!/^ExponentPushToken\[.+\]$/.test(token)) return fail('VALIDATION');
      devices.add(token);
      return ok(undefined);
    },
    async unregisterDevice(token) {
      const f = needProfile();
      if (f) return { ok: false, ...f };
      devices.delete(token);
      return ok(undefined);
    },
  };

  return {
    repo,
    /** Test: thợ xác nhận/huỷ lịch. */
    setBookingStatus(id: string, status: BookingStatus) {
      const b = bookings.find((x) => x.bookingId === id);
      if (b) {
        b.status = status;
        b.canReview = status === 'completed' || b.canReview;
        if (status === 'confirmed') b.events.push({ at: now().toISOString(), kind: 'confirmed' });
      }
    },
    deviceCount: () => devices.size,
    /** Test: điều khiển phần Khám phá/xoá/xuất (xác thực lại, lỗi mạng). */
    discovery,
    /** Test: chèn đánh giá của khách khác cho một thợ. */
    seedReviews: social.seed,
    /** Test: thợ trả lời một đánh giá. */
    replyToReview: social.replyAsOwner,
    reset() {
      social.reset();
      discovery.reset();
      profile = null;
      bookings = [];
      devices = new Set();
      seq = 0;
    },
  };
}

export type MockCustomer = ReturnType<typeof createMockCustomerRepository>;
