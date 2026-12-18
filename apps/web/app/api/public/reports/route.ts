import { clientIp } from '../../../../src/server/client-ip';
import { publicDeps } from '../../../../src/server/deps';
import { handle, readJsonBody } from '../../../../src/server/http';
import { reportProfile } from '../../../../src/server/report-service';

export const dynamic = 'force-dynamic';

/** POST /api/public/reports — BF-15 / W5. zod → Turnstile → rate limit IP 5/ngày → public_report_profile. */
export async function POST(request: Request) {
  return handle(async () =>
    reportProfile(publicDeps(), await readJsonBody(request), clientIp(request.headers)),
  );
}
