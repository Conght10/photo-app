import {
  computeSlots,
  customerPhotographerPageResultSchema,
  customerSlotsDataResultSchema,
  parseIncludes,
  slotsQuerySchema,
  slugSchema,
  type LocalDate,
  type PublicMedia,
} from '@shotbook/shared';
import type { z } from 'zod';
import { NETWORK, parseRpcResult } from './customer-mappers';
import type { CustomerResult, PhotographerPage, SlotsQuery, SlotsResult } from './customer-types';

/**
 * Đọc công khai (trang thợ, giờ trống) qua RPC `customer_get_photographer_page` / `customer_get_slots_data`
 * (migration 20261219000014; khách đã đăng nhập, kể cả ẩn danh) — không còn phụ thuộc API web. Cùng độ lộ ra như
 * trang web: không SĐT/email/ngân hàng, chỉ ảnh đã duyệt. Giờ trống tính tại máy bằng `shared/slots.ts` (một nguồn với web).
 */
export type PublicRpc = <T>(
  fn: 'customer_get_photographer_page' | 'customer_get_slots_data',
  args: Record<string, unknown>,
  parse: (data: unknown) => CustomerResult<T>,
) => Promise<CustomerResult<T>>;

export type PublicReads = {
  rpc: PublicRpc;
  /** Đường dẫn tương đối trong bucket `portfolio-public` → URL công khai. */
  mediaUrl: (path: string) => string;
  now: () => Date;
};

const pageUrl = (r: PublicReads, m: PublicMedia | undefined, size: 'w480' | 'w1080') =>
  m ? r.mediaUrl(m.paths[size]) : null;

type PageRpc = z.infer<typeof customerPhotographerPageResultSchema>;

export async function fetchPhotographerPage(
  r: PublicReads,
  slug: string,
  isSelf: (slug: string) => Promise<boolean>,
  redirects = 1,
): Promise<CustomerResult<PhotographerPage>> {
  if (!slugSchema.safeParse(slug).success) return { ok: false, error: 'NOT_FOUND' };
  const raw = await r.rpc('customer_get_photographer_page', { p_slug: slug }, (d) =>
    parseRpcResult(d, customerPhotographerPageResultSchema, (v) => v),
  );
  if (!raw.ok) return raw;
  const body: PageRpc = raw.value;
  if ('redirectTo' in body) {
    return redirects > 0
      ? fetchPhotographerPage(r, body.redirectTo, isSelf, redirects - 1)
      : { ok: false, error: 'NOT_FOUND' };
  }
  const p = body.profile;
  return {
    ok: true,
    value: {
      slug: p.slug,
      displayName: p.displayName,
      tagline: p.tagline ?? null,
      bio: p.bio ?? null,
      yearsExperience: p.yearsExperience ?? null,
      verified: p.verified ?? false,
      timezone: p.timezone,
      cancelPolicy: p.cancelPolicy ?? null,
      minNoticeHours: p.minNoticeHours,
      holdHours: p.holdHours,
      regions: p.regions ?? [],
      styles: p.styles ?? [],
      categories: p.categories ?? [],
      // Chưa có đánh giá thật (bước F): không bịa số.
      rating: { score: null, count: 0 },
      coverUrl: pageUrl(r, p.cover, 'w1080'),
      avatarUrl: pageUrl(r, p.avatar, 'w480'),
      sampleCount: p.sampleCount ?? 0,
      packages: body.packages.map((k) => ({
        id: k.id,
        name: k.name,
        description: k.description ?? null,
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

/** `daysOff` do server trả (ngày nghỉ / time_off phủ cả khung); ngày kín khách chỉ có `slots = []`. */
export async function fetchSlots(
  r: PublicReads,
  query: SlotsQuery,
): Promise<CustomerResult<SlotsResult>> {
  const q = slotsQuerySchema.safeParse(query);
  if (!q.success) return { ok: false, error: 'VALIDATION' };
  const raw = await r.rpc(
    'customer_get_slots_data',
    { p_slug: q.data.slug, p_from: q.data.from, p_to: q.data.to },
    (d) => parseRpcResult(d, customerSlotsDataResultSchema, (v) => v),
  );
  if (!raw.ok) return raw;
  const d = raw.value;
  const pkg = d.packages.find((k) => k.id === q.data.packageId);
  if (!pkg) return { ok: false, error: 'NOT_FOUND' };
  const toRange = (x: { startsAt: string; endsAt: string }) => ({
    startsAt: new Date(x.startsAt),
    endsAt: new Date(x.endsAt),
  });
  try {
    const slots = computeSlots({
      timeZone: d.timeZone,
      rules: d.rules,
      timeOff: d.timeOff.map(toRange),
      busy: d.busy.map(toRange),
      durationMin: pkg.durationMin,
      bufferMin: d.bufferMin,
      minNoticeHours: d.minNoticeHours,
      now: r.now(),
      fromDate: q.data.from,
      toDate: q.data.to,
    });
    return {
      ok: true,
      value: { timeZone: d.timeZone, slots, daysOff: d.daysOff as LocalDate[] },
    };
  } catch {
    return NETWORK;
  }
}
