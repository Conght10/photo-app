import { isErrorCode, reportRequestSchema, type ErrorCode } from '@shotbook/shared';
import { z } from 'zod';
import type { PublicDeps } from './public-service';
import { fail, ok, type ApiResult } from './result';

const okSchema = z.object({ ok: z.literal(true) });
const errSchema = z.object({ ok: z.literal(false), error: z.string() });

/**
 * POST /api/public/reports — BF-15. zod → Turnstile → rate limit (IP 5/ngày) → public_report_profile.
 * Không ghi nội dung báo cáo, liên hệ hay IP ra log.
 */
export async function reportProfile(
  deps: PublicDeps,
  body: unknown,
  ip: string,
): Promise<ApiResult<{ received: true }>> {
  const parsed = reportRequestSchema.safeParse(body);
  if (!parsed.success) return fail('VALIDATION');
  const r = parsed.data;
  if (!(await deps.verifyCaptcha(r.turnstileToken, ip))) return fail('CAPTCHA');
  if (!(await deps.limit('reportIp', ip))) return fail('RATE_LIMITED');

  const raw = await deps.rpc('public_report_profile', {
    p_slug: r.slug,
    p_reason: r.reason,
    p_detail: r.detail ?? null,
    p_contact: r.contact ?? null,
  });
  if (okSchema.safeParse(raw).success) return ok({ received: true }, 201);
  const e = errSchema.safeParse(raw);
  const code: ErrorCode = e.success && isErrorCode(e.data.error) ? e.data.error : 'INTERNAL';
  return fail(code);
}
