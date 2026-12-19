import { PREVIEW_TTL_SECONDS } from './media-service';
import { opsFail, opsOk, type OpsResult } from './result';
import { parseRpc } from './rpc-parse';
import {
  adminVerificationsListSchema,
  statusResultSchema,
  okOnlySchema,
  verificationPathsSchema,
  type VerificationFiles,
} from './trust-types';
import type { VerificationDecisionBody } from './trust-schemas';
import type { Operator, OpsDeps } from './types';

type Ctx = { deps: OpsDeps; operator: Operator };
export const VERIFICATION_PAGE_SIZE = 20;
export const VERIFICATION_BUCKET = 'verification-private';

export async function listVerifications(
  { deps, operator }: Ctx,
  q: { status: string; method?: string | undefined; cursor: number },
) {
  const raw = await deps.rpc('admin_list_verifications', {
    p_status: q.status,
    p_method: q.method ?? null,
    p_cursor: q.cursor,
    p_limit: VERIFICATION_PAGE_SIZE,
    p_actor: operator.uid,
  });
  return parseRpc(adminVerificationsListSchema, raw);
}

/**
 * Cấp hai URL ký (mặt trước + selfie) ≤ 300 s. RPC ghi audit `verification_file_viewed` TRƯỚC khi ký.
 * URL chỉ đi vào phản hồi `no-store`; không log, không lưu.
 */
export async function issueVerificationFiles(
  { deps, operator }: Ctx,
  verificationId: string,
): Promise<OpsResult<VerificationFiles>> {
  const raw = await deps.rpc('admin_issue_verification_url', {
    p_verification_id: verificationId,
    p_actor: operator.uid,
  });
  const r = parseRpc(verificationPathsSchema, raw);
  if (!r.ok) return r;
  const [front, selfie] = await Promise.all([
    deps.storage.signedUrl(VERIFICATION_BUCKET, r.data.frontPath, PREVIEW_TTL_SECONDS),
    deps.storage.signedUrl(VERIFICATION_BUCKET, r.data.selfiePath, PREVIEW_TTL_SECONDS),
  ]);
  if (!front || !selfie) return opsFail('NOT_FOUND', 'FILES_PURGED');
  return opsOk({
    front,
    selfie,
    ...(r.data.verificationCode ? { verificationCode: r.data.verificationCode } : {}),
    expiresIn: PREVIEW_TTL_SECONDS,
  });
}

export async function decideVerification(
  { deps, operator }: Ctx,
  verificationId: string,
  body: VerificationDecisionBody,
) {
  const approve = body.decision === 'approve';
  const raw = await deps.rpc('admin_decide_verification', {
    p_verification_id: verificationId,
    p_decision: body.decision,
    p_reject_code: body.decision === 'reject' ? body.rejectCode : null,
    p_name_matches_bank: approve ? true : null,
    p_verified_name: approve ? body.verifiedName : null,
    p_bank_check: approve && body.bankCheck ? body.bankCheck : null,
    p_reason: body.reason,
    p_actor: operator.uid,
  });
  return parseRpc(statusResultSchema, raw);
}

export async function revokeVerification(
  { deps, operator }: Ctx,
  body: { ownerId: string; reason: string },
) {
  const raw = await deps.rpc('admin_revoke_verification', {
    p_owner: body.ownerId,
    p_reason: body.reason,
    p_actor: operator.uid,
  });
  return parseRpc(okOnlySchema, raw);
}
