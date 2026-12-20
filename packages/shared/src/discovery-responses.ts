import { z } from 'zod';
import { DISCOVERY_MAX_PAGES } from './constants';

/**
 * Kết quả RPC/Route Khám phá (docs/28 §4.2, §4.3, §5.4; migration 20261220000004..06).
 * Khoá vắng vì SQL dùng `jsonb_strip_nulls`. Cùng thân JSON cho `public_*` (Route web) và `customer_*` (app).
 */

/** Mã điều kiện hiện trên Khám phá (docs/28 §2.6.1), theo thứ tự cố định. */
export const DISCOVERY_BLOCKER_CODES = [
  'PROFILE_ACTIVE',
  'COVER_APPROVED',
  'SAMPLES_MIN',
  'PACKAGE_ACTIVE',
  'REGION_SET',
  'CATEGORY_SET',
  'BANK_SET',
  'VERIFIED',
  'NOT_RESTRICTED',
  'TERMS_ACCEPTED',
] as const;
export const discoveryBlockerCodeSchema = z.enum(DISCOVERY_BLOCKER_CODES);
export type DiscoveryBlockerCode = z.infer<typeof discoveryBlockerCodeSchema>;

export const DISCOVERY_SORTS = ['soonest', 'price_asc', 'price_desc'] as const;
export const discoverySortSchema = z.enum(DISCOVERY_SORTS);
export type DiscoverySort = z.infer<typeof discoverySortSchema>;

/** Thẻ thợ (tối thiểu hoá: không SĐT, tài khoản, owner_id, bio, địa điểm). Ảnh lấy qua `mediaId` (w480 ở danh sách). */
export const discoveryCardSchema = z.object({
  slug: z.string(),
  displayName: z.string(),
  tagline: z.string().optional(),
  avatar: z.object({ mediaId: z.string().uuid() }).optional(),
  cover: z
    .object({
      mediaId: z.string().uuid(),
      blurhash: z.string().optional(),
      width: z.number().int().optional(),
      height: z.number().int().optional(),
    })
    .optional(),
  regions: z.array(z.string()).optional(),
  categories: z.array(z.string()).optional(),
  /** Tên tiếng Việt, song song với `categories` (slug). */
  categoryNames: z.array(z.string()).optional(),
  styles: z.array(z.string()).optional(),
  minPriceVnd: z.number().int().optional(),
  verified: z.boolean().optional(),
  /** Chỉ có khi `count >= 3` cho `avg`. */
  rating: z.object({ count: z.number().int().nonnegative(), avg: z.number().optional() }).optional(),
  /** Ngày VN (YYYY-MM-DD) còn giờ trống sớm nhất; vắng = chưa tính/không còn. */
  nextFreeDate: z.string().optional(),
});
export type DiscoveryCard = z.infer<typeof discoveryCardSchema>;

/**
 * Con trỏ phân trang (không ký, không dữ liệu nhạy cảm): `d` khoá nhóm (ngày/giờ), `h` băm ổn định theo ngày, `o` mã thợ mờ,
 * `s` ngày seed đóng băng, `n` số trang đã lấy (tối đa `DISCOVERY_MAX_PAGES`), `k` kiểu sắp xếp, `p` giá hàng cuối (sắp theo giá).
 * App chỉ chuyển nguyên con trỏ nhận được vào lần gọi sau.
 */
export const discoveryCursorSchema = z.object({
  d: z.string(),
  h: z.string(),
  o: z.string(),
  s: z.string(),
  n: z.number().int().min(0).max(DISCOVERY_MAX_PAGES),
  k: discoverySortSchema,
  p: z.number().int().optional(),
});
export type DiscoveryCursor = z.infer<typeof discoveryCursorSchema>;

/** `public_search_photographers` / `customer_search_photographers` / `GET /api/public/discover/search`. */
export const discoverySearchResultSchema = z.object({
  ok: z.literal(true),
  items: z.array(discoveryCardSchema),
  hasMore: z.boolean(),
  nextCursor: discoveryCursorSchema.optional(),
  rankingVersion: z.string(),
  /** Chỉ khi `p_with_count = true` ở trang đầu: `min(số khớp, 200)`. */
  totalCount: z.number().int().nonnegative().optional(),
  totalCapped: z.boolean().optional(),
});
export type DiscoverySearchResult = z.infer<typeof discoverySearchResultSchema>;

/** `public_discover_home` / `customer_discover_home` / `GET /api/public/discover/home`: nhóm gợi ý F-K04 (≤ 8 thẻ mỗi nhóm). */
export const discoveryHomeGroupSchema = z.object({
  kind: z.enum(['weekend', 'category']),
  categoryId: z.number().int().optional(),
  slug: z.string().optional(),
  name: z.string().optional(),
  items: z.array(discoveryCardSchema),
});
export const discoveryHomeResultSchema = z.object({
  ok: z.literal(true),
  groups: z.array(discoveryHomeGroupSchema),
  rankingVersion: z.string(),
});
export type DiscoveryHomeResult = z.infer<typeof discoveryHomeResultSchema>;

/** Một thợ trong `public_get_busy_batch` / `customer_get_busy_batch`: cùng khoá `public_get_busy` (bỏ `ok`) + `slug`, `minDurationMin`. */
export const discoveryBusyItemSchema = z.object({
  slug: z.string(),
  timeZone: z.string(),
  bufferMin: z.number().int(),
  minNoticeHours: z.number().int(),
  minDurationMin: z.number().int().optional(),
  rules: z.array(z.object({ weekday: z.number().int(), startTime: z.string(), endTime: z.string() })),
  timeOff: z.array(z.object({ startsAt: z.string(), endsAt: z.string() })),
  busy: z.array(z.object({ startsAt: z.string(), endsAt: z.string() })),
});
export const discoveryBusyBatchResultSchema = z.object({
  ok: z.literal(true),
  /** Chỉ thợ `is_listed`; slug không đủ điều kiện bị bỏ, không phân biệt với slug không tồn tại. */
  items: z.array(discoveryBusyItemSchema),
});
export type DiscoveryBusyBatchResult = z.infer<typeof discoveryBusyBatchResultSchema>;

/** `owner_get_discovery_status` (M14). `state`: `suspended` chỉ ở đây. */
export const discoveryStateSchema = z.enum(['off', 'live', 'paused', 'suspended']);
export const ownerDiscoveryStatusSchema = z.object({
  ok: z.literal(true),
  enabled: z.boolean(),
  isListed: z.boolean(),
  state: discoveryStateSchema,
  blockedReasons: z.array(discoveryBlockerCodeSchema),
  /** Đủ 10 mã §2.6.1, cả mục đạt (`ok: true`) lẫn thiếu. */
  checklist: z.array(z.object({ code: discoveryBlockerCodeSchema, ok: z.boolean() })),
  completeness: z.object({ done: z.number().int().min(0).max(8), total: z.literal(8) }),
  approvedSamples: z.number().int().nonnegative(),
  needed: z.object({ samples: z.number().int() }),
});
export type OwnerDiscoveryStatus = z.infer<typeof ownerDiscoveryStatusSchema>;

/** `owner_set_discovery(p_enabled)`; lỗi: `FORBIDDEN` (thợ bị khoá bật), `NOT_FOUND`, `VALIDATION`. */
export const ownerSetDiscoveryResultSchema = z.object({
  ok: z.literal(true),
  isListed: z.boolean(),
  state: z.enum(['off', 'live', 'paused']),
  blockedReasons: z.array(discoveryBlockerCodeSchema),
});
export type OwnerSetDiscoveryResult = z.infer<typeof ownerSetDiscoveryResultSchema>;

/** Query của `GET /api/public/discover/search` (và nguồn tham số cho app): đã chuẩn hoá, trùng quy tắc RPC §4.2. */
export const discoverySearchQuerySchema = z
  .object({
    q: z.string().trim().min(2).max(60).optional(),
    region: z.coerce.number().int().positive().max(32767).optional(),
    cat: z.array(z.coerce.number().int().positive().max(32767)).min(1).max(4).optional(),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    min: z.coerce.number().int().min(0).max(1_000_000_000).optional(),
    max: z.coerce.number().int().min(0).max(1_000_000_000).optional(),
    limit: z.coerce.number().int().min(1).max(20).default(12),
    sort: discoverySortSchema.default('soonest'),
    count: z.boolean().default(false),
    cursor: discoveryCursorSchema.optional(),
  })
  .refine((v) => v.q !== undefined || v.region !== undefined, { message: 'REGION_OR_QUERY_REQUIRED' })
  .refine((v) => v.min === undefined || v.max === undefined || v.min <= v.max, { message: 'BUDGET_RANGE' });
export type DiscoverySearchQuery = z.infer<typeof discoverySearchQuerySchema>;
