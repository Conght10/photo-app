import { buildIcs, publicTokenSchema } from '@shotbook/shared';
import { getBooking, type PublicDeps } from './public-service';
import { fail, ok, type ApiResult } from './result';
import { icsStrings } from '../strings/ics';

/** UID ổn định theo booking nhưng không chứa token (file .ics có thể được đồng bộ/chia sẻ). */
export async function icsUid(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  const hex = Array.from(new Uint8Array(digest).slice(0, 16), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');
  return `${hex}@shotbook`;
}

/**
 * GET /api/public/bookings/:token/ics — chỉ khi `confirmed` và còn chi tiết (BR-14). Chỉ dùng trường
 * mà trang /b/<token> đã hiển thị: gói, tên thợ, giờ. Không SĐT, không tài khoản ngân hàng, không địa điểm.
 */
export async function getBookingIcs(
  deps: PublicDeps,
  token: string,
  ip: string,
): Promise<ApiResult<string>> {
  if (!publicTokenSchema.safeParse(token).success) return fail('NOT_FOUND');
  if (!(await deps.limit('icsIp', ip))) return fail('RATE_LIMITED');
  const booking = await getBooking(deps, token);
  if (!booking.ok) return booking;
  const view = booking.data;
  if (view.status !== 'confirmed' || !view.details) return fail('NOT_FOUND');
  return ok(
    buildIcs({
      uid: await icsUid(token),
      summary: icsStrings.summary(view.packageName, view.photographerName),
      description: icsStrings.description,
      startsAt: new Date(view.startsAt),
      endsAt: new Date(view.details.endsAt),
      stamp: deps.now(),
    }),
  );
}
