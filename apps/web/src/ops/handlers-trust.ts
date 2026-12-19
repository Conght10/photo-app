import { readJsonBody } from '../server/http';
import {
  applyAction,
  exportEvidence,
  listReports,
  resolveReport,
  reviewAction,
  revokeAction,
  setSuspension,
} from './moderation-service';
import { failureResponse, jsonOf } from './result';
import type { OpsHandlerDef } from './route-factory';
import {
  applyActionBodySchema,
  evidenceBodySchema,
  numericParamSchema,
  reportsQuerySchema,
  resolveReportBodySchema,
  reviewActionBodySchema,
  revokeActionBodySchema,
  suspensionBodySchema,
  uuidParamSchema,
  verificationDecisionBodySchema,
  verificationRevokeBodySchema,
  verificationsQuerySchema,
} from './trust-schemas';
import {
  decideVerification,
  issueVerificationFiles,
  listVerifications,
  revokeVerification,
} from './verification-service';

const validation = () => failureResponse(400, 'VALIDATION');
const query = (request: Request) => Object.fromEntries(new URL(request.url).searchParams);
type IdParams = { id: string };
type NoParams = Record<string, never>;

export const verificationsListHandler: OpsHandlerDef<NoParams> = {
  name: 'verifications.list',
  async run({ request, deps, operator }) {
    const q = verificationsQuerySchema.safeParse(query(request));
    if (!q.success) return validation();
    return jsonOf(await listVerifications({ deps, operator }, q.data));
  },
};

/** GET /api/ops/verifications/:id/file — URL ký ≤ 300 s cho giấy tờ + selfie; mỗi lần gọi ghi audit `verification_file_viewed`. */
export const verificationFileHandler: OpsHandlerDef<IdParams> = {
  name: 'verifications.file',
  async run({ params, deps, operator }) {
    const p = uuidParamSchema.safeParse(params);
    if (!p.success) return validation();
    return jsonOf(await issueVerificationFiles({ deps, operator }, p.data.id));
  },
};

export const verificationDecisionHandler: OpsHandlerDef<IdParams> = {
  name: 'verifications.decision',
  async run({ request, params, deps, operator }) {
    const p = uuidParamSchema.safeParse(params);
    const body = verificationDecisionBodySchema.safeParse(await readJsonBody(request));
    if (!p.success || !body.success) return validation();
    return jsonOf(await decideVerification({ deps, operator }, p.data.id, body.data));
  },
};

export const verificationRevokeHandler: OpsHandlerDef<NoParams> = {
  name: 'verifications.revoke',
  minRole: 'admin',
  async run({ request, deps, operator }) {
    const body = verificationRevokeBodySchema.safeParse(await readJsonBody(request));
    if (!body.success) return validation();
    return jsonOf(await revokeVerification({ deps, operator }, body.data));
  },
};

export const reportsListHandler: OpsHandlerDef<NoParams> = {
  name: 'reports.list',
  async run({ request, deps, operator }) {
    const q = reportsQuerySchema.safeParse(query(request));
    if (!q.success) return validation();
    return jsonOf(await listReports({ deps, operator }, q.data));
  },
};

export const reportResolveHandler: OpsHandlerDef<IdParams> = {
  name: 'reports.resolve',
  async run({ request, params, deps, operator }) {
    const p = uuidParamSchema.safeParse(params);
    const body = resolveReportBodySchema.safeParse(await readJsonBody(request));
    if (!p.success || !body.success) return validation();
    return jsonOf(await resolveReport({ deps, operator }, p.data.id, body.data));
  },
};

export const actionApplyHandler: OpsHandlerDef<NoParams> = {
  name: 'moderationActions.apply',
  async run({ request, deps, operator }) {
    const body = applyActionBodySchema.safeParse(await readJsonBody(request));
    if (!body.success) return validation();
    return jsonOf(await applyAction({ deps, operator }, body.data));
  },
};

export const actionRevokeHandler: OpsHandlerDef<IdParams> = {
  name: 'moderationActions.revoke',
  minRole: 'admin',
  async run({ request, params, deps, operator }) {
    const p = numericParamSchema.safeParse(params);
    const body = revokeActionBodySchema.safeParse(await readJsonBody(request));
    if (!p.success || !body.success) return validation();
    return jsonOf(await revokeAction({ deps, operator }, Number(p.data.id), body.data.reason));
  },
};

export const reviewActionHandler: OpsHandlerDef<IdParams> = {
  name: 'reviews.action',
  async run({ request, params, deps, operator }) {
    const p = uuidParamSchema.safeParse(params);
    const body = reviewActionBodySchema.safeParse(await readJsonBody(request));
    if (!p.success || !body.success) return validation();
    return jsonOf(await reviewAction({ deps, operator }, p.data.id, body.data));
  },
};

/** Khoá/gỡ khoá hồ sơ thợ hoặc tài khoản khách. Gỡ khoá chỉ quản trị (kiểm trong service, theo `op`). */
export const suspensionHandler: OpsHandlerDef<NoParams> = {
  name: 'suspensions.set',
  async run({ request, deps, operator }) {
    const body = suspensionBodySchema.safeParse(await readJsonBody(request));
    if (!body.success) return validation();
    return jsonOf(await setSuspension({ deps, operator }, body.data));
  },
};

export const evidenceHandler: OpsHandlerDef<IdParams> = {
  name: 'bookings.evidence',
  minRole: 'admin',
  async run({ request, params, deps, operator }) {
    const p = uuidParamSchema.safeParse(params);
    const body = evidenceBodySchema.safeParse(await readJsonBody(request));
    if (!p.success || !body.success) return validation();
    return jsonOf(await exportEvidence({ deps, operator }, p.data.id, body.data));
  },
};
