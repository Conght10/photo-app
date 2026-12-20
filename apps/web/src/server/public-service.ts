import {
  addDays,
  computeSlots,
  createBookingRequestSchema,
  diffDays,
  epochToLocalDate,
  isErrorCode,
  publicTokenSchema,
  slotsQuerySchema,
  slugSchema,
  zonedToEpoch,
  publicMediaUrl,
  pickDerivedWidth,
  type ErrorCode,
  type LocalDate,
} from '@shotbook/shared';
import { z } from 'zod';
import { toBookingView, type PublicBookingView } from './booking-view';
import type { Rpc } from './postgrest';
import type { Limiter } from './rate-limit';
import { fail, ok, type ApiResult } from './result';
import type { CaptchaVerifier } from './turnstile';

/**
 * Nghiệp vụ của các route công khai (docs/04 §1). Không phụ thuộc Next.js: nhận RPC, captcha và
 * rate limit qua tham số để test được. Chỉ gọi RPC `public_*`; không đọc bảng trực tiếp.
 */
export type PublicDeps = {
  rpc: Rpc;
  storagePublicUrl: string;
  verifyCaptcha: CaptchaVerifier;
  limit: Limiter;
  now: () => Date;
};

/** Phiên bản chính sách quyền riêng tư khách đồng ý ở W3 (lưu bookings.privacy_version). */
export const PRIVACY_VERSION = 'privacy-2026-12';
/** Không cho xem/đặt quá 180 ngày tới (docs/04). */
const MAX_DAYS_AHEAD = 180;

const rpcErrorSchema = z.object({ ok: z.literal(false), error: z.string() });

/** `{ok:false,error}` của rpc_error → mã ổn định; mã lạ → INTERNAL (không lộ chi tiết). */
function rpcFailure(raw: unknown): ErrorCode {
  const e = rpcErrorSchema.safeParse(raw);
  return e.success && isErrorCode(e.data.error) ? e.data.error : 'INTERNAL';
}

// ---------------------------------------------------------------- hồ sơ (W1)
const publicMediaSchema = z.object({
  id: z.string().uuid(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  blurhash: z.string().nullable().optional(),
  categoryId: z.number().int().positive().nullable().optional(),
  caption: z.string().nullable().optional(),
  altText: z.string().nullable().optional(),
  paths: z.object({ w480: z.string(), w1080: z.string(), w1920: z.string() }),
});

export const profileRpcSchema = z.object({
  ok: z.literal(true),
  profile: z.object({
    slug: z.string(),
    displayName: z.string(),
    bio: z.string().nullable(),
    avatarUrl: z.string().nullable(),
    timezone: z.string(),
    cancelPolicy: z.string().nullable(),
    acceptsDeposit: z.boolean(),
    // Chờ backend (P6c): public_get_profile chưa trả; thiếu khoá = bản RPC cũ. Giờ giữ lịch + báo trước tối thiểu.
    holdHours: z.number().int().optional(),
    minNoticeHours: z.number().int().optional(),
    tagline: z.string().optional(),
    yearsExperience: z.number().int().optional(),
    verified: z.boolean().optional(),
    cover: publicMediaSchema.optional(),
    avatar: publicMediaSchema.optional(),
    styles: z.array(z.object({ slug: z.string(), name: z.string() })).optional(),
    regions: z
      .array(
        z.object({ id: z.number(), slug: z.string(), name: z.string(), isPrimary: z.boolean() }),
      )
      .optional(),
    categories: z
      .array(z.object({ id: z.number(), slug: z.string(), name: z.string() }))
      .optional(),
    sampleCount: z.number().int().nonnegative().optional(),
    // Thêm ở 20261219000028: `avg` chỉ có khi count >= RATING_MIN_COUNT (BR-67); thiếu khoá = bản cũ.
    rating: z.object({ count: z.number().int().nonnegative(), avg: z.number().optional() }).optional(),
  }),
  packages: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      description: z.string().nullable(),
      priceVnd: z.number().int(),
      durationMin: z.number().int(),
      depositPercent: z.number().int(),
      depositVnd: z.number().int(),
      // Thêm ở bước B (docs/28 §2.5): đọc bằng parseIncludes; thiếu khoá = gói chưa ghi "gồm gì".
      includes: z.unknown().optional(),
      // Bước L (BR-80): true chỉ khi gói bật duyệt tay và cọc > 0; thiếu khoá = bản cũ.
      requiresApproval: z.boolean().optional(),
    }),
  ),
  portfolio: z.array(publicMediaSchema).optional(),
});
const redirectRpcSchema = z.object({ ok: z.literal(true), redirectTo: z.string() });

export type PublicProfile = z.infer<typeof profileRpcSchema>['profile'] & {
  packages: z.infer<typeof profileRpcSchema>['packages'];
  portfolio: (z.infer<typeof publicMediaSchema> & { url: string })[];
  coverImageUrl: string | null;
  avatarImageUrl: string | null;
};
export type ProfileResult =
  { kind: 'profile'; profile: PublicProfile } | { kind: 'redirect'; slug: string };

export async function getProfile(
  deps: PublicDeps,
  slug: string,
): Promise<ApiResult<ProfileResult>> {
  if (!slugSchema.safeParse(slug).success) return fail('NOT_FOUND');
  const raw = await deps.rpc('public_get_profile', { p_slug: slug });
  const redirect = redirectRpcSchema.safeParse(raw);
  // BF-12: slug cũ trong 90 ngày → chuyển hướng 308
  if (redirect.success) return ok({ kind: 'redirect', slug: redirect.data.redirectTo });
  const parsed = profileRpcSchema.safeParse(raw);
  if (!parsed.success) return fail(rpcFailure(raw));
  return ok({
    kind: 'profile',
    profile: {
      ...parsed.data.profile,
      packages: parsed.data.packages,
      portfolio: (parsed.data.portfolio ?? []).map((media) => ({
        ...media,
        url: publicMediaUrl(deps.storagePublicUrl, media.id, pickDerivedWidth(1080)),
      })),
      coverImageUrl: parsed.data.profile.cover
        ? publicMediaUrl(
            deps.storagePublicUrl,
            parsed.data.profile.cover.id,
            pickDerivedWidth(1920),
          )
        : null,
      avatarImageUrl: parsed.data.profile.avatar
        ? publicMediaUrl(
            deps.storagePublicUrl,
            parsed.data.profile.avatar.id,
            pickDerivedWidth(480),
          )
        : null,
    },
  });
}

const publicMediaPageSchema = z.object({
  ok: z.literal(true),
  items: z.array(publicMediaSchema),
  nextCursor: z.number().int().nonnegative().nullable().optional(),
});

export async function getPublicMedia(
  deps: PublicDeps,
  slug: string,
  cursor: number,
  categoryId: number | null = null,
) {
  if (
    !slugSchema.safeParse(slug).success ||
    !Number.isInteger(cursor) ||
    cursor < 0 ||
    (categoryId !== null && !(Number.isInteger(categoryId) && categoryId > 0 && categoryId < 32768))
  )
    return fail('VALIDATION');
  const raw = await deps.rpc('public_get_media', {
    p_slug: slug,
    p_cursor: cursor,
    p_limit: 24,
    ...(categoryId !== null ? { p_category_id: categoryId } : {}),
  });
  const parsed = publicMediaPageSchema.safeParse(raw);
  if (!parsed.success) return fail(rpcFailure(raw));
  return ok({
    items: parsed.data.items.map((media) => ({
      ...media,
      url: publicMediaUrl(deps.storagePublicUrl, media.id, pickDerivedWidth(1080)),
      thumbUrl: publicMediaUrl(deps.storagePublicUrl, media.id, pickDerivedWidth(480)),
    })),
    nextCursor: parsed.data.nextCursor ?? null,
  });
}

// ---------------------------------------------------------------- giờ trống (W2)
const busyRpcSchema = z.object({
  ok: z.literal(true),
  timeZone: z.string(),
  bufferMin: z.number().int(),
  minNoticeHours: z.number().int(),
  // Chờ backend (P6c): public_get_busy chưa trả holdHours/daysOff; thiếu khoá = bản RPC cũ.
  holdHours: z.number().int().optional(),
  daysOff: z.array(z.string()).optional(),
  rules: z.array(
    z.object({ weekday: z.number().int(), startTime: z.string(), endTime: z.string() }),
  ),
  timeOff: z.array(z.object({ startsAt: z.string(), endsAt: z.string() })),
  busy: z.array(z.object({ startsAt: z.string(), endsAt: z.string() })),
});

export type SlotsResult = {
  timeZone: string;
  packageId: string;
  /** Giờ giữ lịch chờ cọc; thiếu = backend chưa trả (lấy từ hồ sơ nếu có). */
  holdHours?: number;
  minNoticeHours: number;
  /** Ngày nghỉ (không làm việc / nghỉ cả ngày), khác ngày kín lịch; thiếu = backend chưa trả. */
  daysOff?: string[];
  days: { date: LocalDate; slots: string[] }[];
};

export async function getSlots(
  deps: PublicDeps,
  query: Record<string, string | undefined>,
): Promise<ApiResult<SlotsResult>> {
  const q = slotsQuerySchema.safeParse(query);
  if (!q.success) return fail('VALIDATION');
  const profile = await getProfile(deps, q.data.slug);
  if (!profile.ok || profile.data.kind !== 'profile') return fail('NOT_FOUND');
  const { timezone, packages } = profile.data.profile;
  const pkg = packages.find((p) => p.id === q.data.packageId);
  if (!pkg) return fail('NOT_FOUND');

  const now = deps.now();
  const today = epochToLocalDate(now.getTime(), timezone);
  // Kẹp khoảng vào [hôm nay, hôm nay + 180 ngày] — so ngày bằng diffDays, không so chuỗi.
  const from: LocalDate = diffDays(today, q.data.from) < 0 ? today : q.data.from;
  const last = addDays(today, MAX_DAYS_AHEAD);
  const to: LocalDate = diffDays(last, q.data.to) > 0 ? last : q.data.to;
  if (diffDays(from, to) < 0) {
    return ok({
      timeZone: timezone,
      packageId: pkg.id,
      ...(profile.data.profile.holdHours !== undefined ? { holdHours: profile.data.profile.holdHours } : {}),
      minNoticeHours: profile.data.profile.minNoticeHours ?? 0,
      days: [],
    });
  }

  const raw = await deps.rpc('public_get_busy', {
    p_slug: q.data.slug,
    p_from: new Date(zonedToEpoch(from, 0, timezone)).toISOString(),
    p_to: new Date(zonedToEpoch(addDays(to, 1), 0, timezone)).toISOString(),
  });
  const busy = busyRpcSchema.safeParse(raw);
  if (!busy.success) return fail(rpcFailure(raw));
  const toRange = (r: { startsAt: string; endsAt: string }) => ({
    startsAt: new Date(r.startsAt),
    endsAt: new Date(r.endsAt),
  });
  const slots = computeSlots({
    timeZone: busy.data.timeZone,
    rules: busy.data.rules,
    timeOff: busy.data.timeOff.map(toRange),
    busy: busy.data.busy.map(toRange),
    durationMin: pkg.durationMin,
    bufferMin: busy.data.bufferMin,
    minNoticeHours: busy.data.minNoticeHours,
    now,
    fromDate: from,
    toDate: to,
  });
  const days = (Object.keys(slots).sort() as LocalDate[]).map((date) => ({
    date,
    slots: slots[date] ?? [],
  }));
  const holdHours = busy.data.holdHours ?? profile.data.profile.holdHours;
  return ok({
    timeZone: busy.data.timeZone,
    packageId: pkg.id,
    ...(holdHours !== undefined ? { holdHours } : {}),
    minNoticeHours: busy.data.minNoticeHours,
    ...(busy.data.daysOff ? { daysOff: busy.data.daysOff } : {}),
    days,
  });
}

// ---------------------------------------------------------------- đặt lịch (W3, BF-02)
const createdRpcSchema = z.object({
  ok: z.literal(true),
  publicToken: z.string(),
  status: z.string(),
});

export async function createBooking(
  deps: PublicDeps,
  body: unknown,
  ip: string,
): Promise<ApiResult<{ publicToken: string; status: string }>> {
  const parsed = createBookingRequestSchema.safeParse(body);
  if (!parsed.success) return fail('VALIDATION');
  const b = parsed.data;
  // Thứ tự theo docs/04: zod → Turnstile → rate limit → DB.
  if (!(await deps.verifyCaptcha(b.turnstileToken, ip))) return fail('CAPTCHA');
  if (!(await deps.limit('bookingIp', ip))) return fail('RATE_LIMITED');
  if (!(await deps.limit('bookingPhone', b.client.phone))) return fail('RATE_LIMITED');

  // Giá/cọc KHÔNG nhận từ client: RPC tính lại từ packages (BR-01).
  const raw = await deps.rpc('public_create_booking', {
    p_slug: b.slug,
    p_package_id: b.packageId,
    p_starts_at: b.startsAt,
    p_client: {
      name: b.client.name,
      phone: b.client.phone,
      zalo: b.client.zalo ?? '',
      email: b.client.email ?? '',
    },
    p_location: b.location ?? null,
    p_note: b.note ?? null,
    p_privacy_version: PRIVACY_VERSION,
  });
  const created = createdRpcSchema.safeParse(raw);
  if (!created.success) return fail(rpcFailure(raw));
  return ok({ publicToken: created.data.publicToken, status: created.data.status }, 201);
}

// ---------------------------------------------------------------- xem booking (W4)
const bookingRpcSchema = z.object({ ok: z.literal(true), booking: z.unknown() });

export async function getBooking(
  deps: PublicDeps,
  token: string,
): Promise<ApiResult<PublicBookingView>> {
  // Token sai định dạng cũng trả 404 như token không tồn tại (không cho dò — T8).
  if (!publicTokenSchema.safeParse(token).success) return fail('NOT_FOUND');
  const raw = await deps.rpc('public_get_booking', { p_token: token });
  const parsed = bookingRpcSchema.safeParse(raw);
  if (!parsed.success) return fail(rpcFailure(raw) === 'NOT_FOUND' ? 'NOT_FOUND' : 'INTERNAL');
  const view = toBookingView(parsed.data.booking);
  return view ? ok(view) : fail('INTERNAL');
}

// ---------------------------------------------------------------- báo đã chuyển (BF-03)
const claimedRpcSchema = z.object({ ok: z.literal(true), holdExpiresAt: z.string().nullable() });

export async function claimPaid(
  deps: PublicDeps,
  token: string,
): Promise<ApiResult<{ holdExpiresAt: string | null }>> {
  if (!publicTokenSchema.safeParse(token).success) return fail('NOT_FOUND');
  if (!(await deps.limit('claimToken', token))) return fail('RATE_LIMITED');
  const raw = await deps.rpc('public_claim_paid', { p_token: token });
  const parsed = claimedRpcSchema.safeParse(raw);
  if (!parsed.success) return fail(rpcFailure(raw));
  return ok({ holdExpiresAt: parsed.data.holdExpiresAt });
}
