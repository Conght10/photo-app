import { opsFail, type OpsResult } from './result';
import { parseRpc } from './rpc-parse';
import {
  RESOLUTION_OF,
  ACTION_KINDS,
  type ApplyActionBody,
  type ReportAction,
  type ReviewActionBody,
  type SuspensionBody,
} from './trust-schemas';
import {
  actionResultSchema,
  adminReportsListSchema,
  evidenceResultSchema,
  okOnlySchema,
  statusResultSchema,
} from './trust-types';
import type { Operator, OpsDeps } from './types';

type Ctx = { deps: OpsDeps; operator: Operator };
export const REPORT_PAGE_SIZE = 20;

/** Chỉ quản trị: chấm dứt tài khoản, gỡ hành động/gỡ khoá (có thể đảo bậc 4), xuất bằng chứng (RPC chỉ yêu cầu operator, đây là hạn chế thêm). */
const adminOnly = (c: Ctx): OpsResult<never> | null =>
  c.operator.role === 'admin' ? null : opsFail('FORBIDDEN', 'ROLE_FORBIDDEN');

export async function listReports(
  { deps, operator }: Ctx,
  q: { status: string; targetType?: string | undefined; severity?: string | undefined; cursor: number },
) {
  const raw = await deps.rpc('admin_list_reports', {
    p_target_type: q.targetType ?? null,
    p_status: q.status,
    p_severity: q.severity ?? null,
    p_cursor: q.cursor,
    p_limit: REPORT_PAGE_SIZE,
    p_actor: operator.uid,
  });
  return parseRpc(adminReportsListSchema, raw);
}

export async function resolveReport(
  ctx: Ctx,
  reportId: string,
  body: { action: ReportAction; reason: string },
) {
  if (body.action === 'terminate') {
    const denied = adminOnly(ctx);
    if (denied) return denied;
  }
  const raw = await ctx.deps.rpc('admin_resolve_report', {
    p_report_id: reportId,
    p_resolution: RESOLUTION_OF[body.action],
    p_action: body.action,
    p_reason: body.reason,
    p_actor: ctx.operator.uid,
  });
  return parseRpc(statusResultSchema, raw);
}

export async function applyAction(ctx: Ctx, body: ApplyActionBody) {
  if (body.kind === 'terminate') {
    const denied = adminOnly(ctx);
    if (denied) return denied;
  }
  const raw = await ctx.deps.rpc('admin_apply_moderation_action', {
    p_subject_type: body.subjectType,
    p_subject_id: body.subjectId,
    p_level: ACTION_KINDS[body.kind].level,
    p_kind: body.kind,
    p_reason_code: body.reasonCode,
    p_expires_at: body.expiresAt ?? null,
    p_report_id: body.reportId ?? null,
    p_reason: body.reason,
    p_actor: ctx.operator.uid,
  });
  return parseRpc(actionResultSchema, raw);
}

export async function revokeAction(ctx: Ctx, actionId: number, reason: string) {
  const denied = adminOnly(ctx);
  if (denied) return denied;
  const raw = await ctx.deps.rpc('admin_revoke_moderation_action', {
    p_action_id: actionId,
    p_reason: reason,
    p_actor: ctx.operator.uid,
  });
  return parseRpc(okOnlySchema, raw);
}

export async function reviewAction(ctx: Ctx, reviewId: string, body: ReviewActionBody) {
  const { deps, operator } = ctx;
  const common = { p_review_id: reviewId, p_reason: body.reason, p_actor: operator.uid };
  if (body.op === 'hide') {
    const raw = await deps.rpc('admin_hide_review', { ...common, p_reason_code: body.reasonCode });
    return parseRpc(actionResultSchema, raw);
  }
  if (body.op === 'restore') {
    const raw = await deps.rpc('admin_restore_review', { ...common, p_reason_code: body.reasonCode });
    return parseRpc(okOnlySchema, raw);
  }
  const raw = await deps.rpc('admin_set_review_counts', { ...common, p_counts: body.counts });
  return parseRpc(okOnlySchema, raw);
}

export async function setSuspension(ctx: Ctx, body: SuspensionBody) {
  if (body.op === 'unsuspend') {
    const denied = adminOnly(ctx);
    if (denied) return denied;
  }
  const { deps, operator } = ctx;
  const fn = `admin_${body.op}_${body.target}`;
  const key = body.target === 'profile' ? 'p_owner' : 'p_customer';
  const raw = await deps.rpc(fn, { [key]: body.targetId, p_reason: body.reason, p_actor: operator.uid });
  return parseRpc(actionResultSchema, raw);
}

export async function exportEvidence(
  ctx: Ctx,
  bookingId: string,
  body: { requesterKind: 'customer' | 'authority'; reason: string },
) {
  const denied = adminOnly(ctx);
  if (denied) return denied;
  const raw = await ctx.deps.rpc('admin_export_booking_evidence', {
    p_booking_id: bookingId,
    p_requester_kind: body.requesterKind,
    p_reason: body.reason,
    p_actor: ctx.operator.uid,
  });
  return parseRpc(evidenceResultSchema, raw);
}
