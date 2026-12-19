import 'server-only';
import { notFound, permanentRedirect } from 'next/navigation';
import { cache } from 'react';
import { publicDeps } from './deps';
import { getPublicReviews } from './public-reviews';
import {
  getBooking,
  getProfile,
  getPublicMedia,
  getSlots,
  type PublicProfile,
} from './public-service';

/**
 * Dữ liệu cho trang (server component). Gộp lời gọi trùng trong cùng request (metadata + trang).
 * Trang không tự rate limit — giới hạn IP cho trang đặt ở Cloudflare (docs/04, docs/16).
 */
export const loadProfile = cache(async (slug: string): Promise<PublicProfile> => {
  const r = await getProfile(publicDeps(), slug);
  if (!r.ok) {
    if (r.code === 'NOT_FOUND') notFound();
    throw new Error(r.code);
  }
  // BF-12: slug cũ còn trong 90 ngày → 308 sang slug mới
  if (r.data.kind === 'redirect') permanentRedirect(`/${r.data.slug}`);
  return r.data.profile;
});

export async function loadPublicMedia(slug: string, cursor: number) {
  const r = await getPublicMedia(publicDeps(), slug, cursor);
  if (!r.ok) {
    if (r.code === 'NOT_FOUND' || r.code === 'VALIDATION') notFound();
    throw new Error(r.code);
  }
  return r.data;
}

export async function loadSlots(slug: string, packageId: string, from: string, to: string) {
  const r = await getSlots(publicDeps(), { slug, packageId, from, to });
  if (!r.ok) {
    if (r.code === 'NOT_FOUND' || r.code === 'VALIDATION') notFound();
    throw new Error(r.code);
  }
  return r.data;
}

export async function loadBooking(token: string) {
  const r = await getBooking(publicDeps(), token);
  if (!r.ok) {
    if (r.code === 'NOT_FOUND') notFound();
    throw new Error(r.code);
  }
  return r.data;
}

/** Đánh giá trang đầu cho W1. Lỗi không làm hỏng cả trang thợ → trả null (nhóm đánh giá ẩn). */
export async function loadReviews(slug: string) {
  const r = await getPublicReviews(publicDeps(), slug, 0).catch(() => null);
  return r?.ok ? r.data : null;
}
