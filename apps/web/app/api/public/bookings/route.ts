import { clientIp } from '../../../../src/server/client-ip';
import { publicDeps } from '../../../../src/server/deps';
import { handle, readJsonBody } from '../../../../src/server/http';
import { createBooking } from '../../../../src/server/public-service';

export const dynamic = 'force-dynamic';

/** POST /api/public/bookings — BF-02. zod → Turnstile → rate limit (IP, SĐT) → public_create_booking. */
export async function POST(request: Request) {
  return handle(async () =>
    createBooking(publicDeps(), await readJsonBody(request), clientIp(request.headers)),
  );
}
