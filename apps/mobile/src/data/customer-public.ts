import {
  addDays,
  diffDays,
  parseIncludes,
  slotsQuerySchema,
  slugSchema,
  type LocalDate,
  type SlotsByDate,
} from '@shotbook/shared';
import { z } from 'zod';
import { errorOf } from './customer-mappers';
import type { CustomerResult, PhotographerPage, SlotsQuery, SlotsResult } from './customer-types';

/**
 * Đọc công khai (trang thợ, giờ trống) qua API web `/api/public/*` (docs/04 §1): `public_get_profile` và
 * `public_get_busy` chỉ cấp cho `service_role` nên app không gọi RPC trực tiếp được. Cùng đường với trang
 * đặt lịch web; không gửi token/định danh người dùng.
 */
export type PublicFetch = (
  url: string,
) => Promise<{ status: number; json: () => Promise<unknown> }>;

export type PublicApi = { baseUrl: string; fetch: PublicFetch };

/** Mặc định nếu thợ chưa cấu hình khác (DB: `hold_hours` 6, `min_notice_hours` 24) — API web chưa trả hai số này. */
export const DEFAULT_HOLD_HOURS = 6;
export const DEFAULT_MIN_NOTICE_HOURS = 24;

const net = { ok: false, error: 'NETWORK' } as const;

const profileBody = z.union([
  z.object({ kind: z.literal('redirect'), slug: z.string() }),
  z.object({
    kind: z.literal('profile'),
    profile: z.object({
      slug: z.string(),
      displayName: z.string(),
      bio: z.string().nullable(),
      timezone: z.string(),
      cancelPolicy: z.string().nullable(),
      tagline: z.string().optional(),
      yearsExperience: z.number().int().optional(),
      verified: z.boolean().optional(),
      styles: z.array(z.object({ slug: z.string(), name: z.string() })).optional(),
      regions: z
        .array(z.object({ id: z.number(), name: z.string(), isPrimary: z.boolean() }))
        .optional(),
      categories: z.array(z.object({ id: z.number(), name: z.string() })).optional(),
      sampleCount: z.number().int().optional(),
      coverImageUrl: z.string().nullable(),
      avatarImageUrl: z.string().nullable(),
      packages: z.array(
        z.object({
          id: z.string(),
          name: z.string(),
          description: z.string().nullable(),
          priceVnd: z.number().int(),
          durationMin: z.number().int(),
          depositPercent: z.number().int(),
          depositVnd: z.number().int(),
          includes: z.unknown().optional(),
        }),
      ),
    }),
  }),
]);
const slotsBody = z.object({
  timeZone: z.string(),
  days: z.array(z.object({ date: z.string(), slots: z.array(z.string()) })),
});
const errorBody = z.object({ error: z.object({ code: z.string() }) });

async function get(api: PublicApi, path: string): Promise<CustomerResult<unknown>> {
  try {
    const res = await api.fetch(`${api.baseUrl}${path}`);
    const body = await res.json();
    if (res.status >= 200 && res.status < 300) return { ok: true, value: body };
    const e = errorBody.safeParse(body);
    return e.success ? { ok: false, error: errorOf(e.data.error.code) } : net;
  } catch {
    return net;
  }
}

export async function fetchPhotographerPage(
  api: PublicApi,
  slug: string,
  isSelf: (slug: string) => Promise<boolean>,
  redirects = 1,
): Promise<CustomerResult<PhotographerPage>> {
  if (!slugSchema.safeParse(slug).success) return { ok: false, error: 'NOT_FOUND' };
  const raw = await get(api, `/api/public/profile/${encodeURIComponent(slug)}`);
  if (!raw.ok) return raw;
  const body = profileBody.safeParse(raw.value);
  if (!body.success) return net;
  if (body.data.kind === 'redirect') {
    return redirects > 0
      ? fetchPhotographerPage(api, body.data.slug, isSelf, redirects - 1)
      : { ok: false, error: 'NOT_FOUND' };
  }
  const p = body.data.profile;
  return {
    ok: true,
    value: {
      slug: p.slug,
      displayName: p.displayName,
      tagline: p.tagline ?? null,
      bio: p.bio,
      yearsExperience: p.yearsExperience ?? null,
      verified: p.verified ?? false,
      timezone: p.timezone,
      cancelPolicy: p.cancelPolicy,
      minNoticeHours: DEFAULT_MIN_NOTICE_HOURS,
      holdHours: DEFAULT_HOLD_HOURS,
      regions: p.regions ?? [],
      styles: p.styles ?? [],
      categories: p.categories ?? [],
      // Chưa có đánh giá thật (bước F): không bịa số.
      rating: { score: null, count: 0 },
      coverUrl: p.coverImageUrl,
      avatarUrl: p.avatarImageUrl,
      sampleCount: p.sampleCount ?? 0,
      packages: p.packages.map((k) => ({
        id: k.id,
        name: k.name,
        description: k.description,
        priceVnd: k.priceVnd,
        durationMin: k.durationMin,
        depositPercent: k.depositPercent,
        depositVnd: k.depositVnd,
        includes: parseIncludes(k.includes),
      })),
      isSelf: await isSelf(p.slug),
    },
  };
}

/** Ngày không có giờ nào: API web không phân biệt "nghỉ" với "kín" → `daysOff` để trống (UI ghi "Kín"). */
export async function fetchSlots(
  api: PublicApi,
  query: SlotsQuery,
): Promise<CustomerResult<SlotsResult>> {
  const q = slotsQuerySchema.safeParse(query);
  if (!q.success) return { ok: false, error: 'VALIDATION' };
  const params = new URLSearchParams({
    slug: q.data.slug,
    packageId: q.data.packageId,
    from: q.data.from,
    to: q.data.to,
  });
  const raw = await get(api, `/api/public/slots?${params.toString()}`);
  if (!raw.ok) return raw;
  const body = slotsBody.safeParse(raw.value);
  if (!body.success) return net;
  const slots: SlotsByDate = {};
  // API chỉ trả ngày trong [hôm nay, +180]; lấp đủ khoảng yêu cầu bằng [] để UI không gặp ngày vắng.
  const span = diffDays(q.data.from, q.data.to);
  for (let i = 0; i <= span; i++) slots[addDays(q.data.from, i)] = [];
  for (const d of body.data.days) slots[d.date as LocalDate] = d.slots;
  return { ok: true, value: { timeZone: body.data.timeZone, slots, daysOff: [] } };
}
