import { clientIp } from '../../../../../../src/server/client-ip';
import { publicDeps } from '../../../../../../src/server/deps';
import { toResponse } from '../../../../../../src/server/http';
import { getBookingIcs } from '../../../../../../src/server/ics-service';
import { icsStrings } from '../../../../../../src/strings/ics';

export const dynamic = 'force-dynamic';

/** GET /api/public/bookings/:token/ics — tải lịch .ics, chỉ khi booking đã xác nhận. */
export async function GET(request: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  try {
    const result = await getBookingIcs(publicDeps(), token, clientIp(request.headers));
    if (!result.ok) return toResponse(result);
    return new Response(result.data, {
      headers: {
        'Content-Type': 'text/calendar; charset=utf-8',
        'Content-Disposition': `attachment; filename="${icsStrings.filename}"`,
        'Cache-Control': 'no-store',
        'X-Robots-Tag': 'noindex, nofollow',
        'Referrer-Policy': 'no-referrer',
      },
    });
  } catch {
    return toResponse({ ok: false, code: 'INTERNAL' });
  }
}
