import { readJsonBody } from '../server/http';
import {
  approveBatch,
  claimItem,
  decideAppeal,
  decideMedia,
  getMediaReview,
  issuePreview,
  listAppeals,
  listQueue,
} from './media-service';
import { failureResponse, jsonOf } from './result';
import type { OpsHandlerDef } from './route-factory';
import {
  appealDecisionBodySchema,
  appealsQuerySchema,
  batchApproveBodySchema,
  mediaDecisionBodySchema,
  mediaIdParamSchema,
  numericIdParamSchema,
  queueQuerySchema,
} from './schemas';

const validation = () => failureResponse(400, 'VALIDATION');
const query = (request: Request) => Object.fromEntries(new URL(request.url).searchParams);
type IdParams = { id: string };
type NoParams = Record<string, never>;

export const queueHandler: OpsHandlerDef<NoParams> = {
  name: 'media.queue',
  async run({ request, deps, operator }) {
    const q = queueQuerySchema.safeParse(query(request));
    if (!q.success) return validation();
    return jsonOf(await listQueue({ deps, operator }, q.data));
  },
};

export const mediaDetailHandler: OpsHandlerDef<IdParams> = {
  name: 'media.detail',
  async run({ params, deps, operator }) {
    const p = mediaIdParamSchema.safeParse(params);
    if (!p.success) return validation();
    return jsonOf(await getMediaReview({ deps, operator }, p.data.id));
  },
};

/** GET /api/ops/media/:id/preview — URL ký ≤ 300 s; mỗi lần gọi ghi audit `media_preview_viewed`. */
export const mediaPreviewHandler: OpsHandlerDef<IdParams> = {
  name: 'media.preview',
  async run({ params, deps, operator }) {
    const p = mediaIdParamSchema.safeParse(params);
    if (!p.success) return validation();
    return jsonOf(await issuePreview({ deps, operator }, p.data.id));
  },
};

export const mediaDecisionHandler: OpsHandlerDef<IdParams> = {
  name: 'media.decision',
  async run({ request, params, deps, operator }) {
    const p = mediaIdParamSchema.safeParse(params);
    const body = mediaDecisionBodySchema.safeParse(await readJsonBody(request));
    if (!p.success || !body.success) return validation();
    return jsonOf(await decideMedia({ deps, operator }, p.data.id, body.data));
  },
};

export const mediaBatchHandler: OpsHandlerDef<NoParams> = {
  name: 'media.batchDecision',
  async run({ request, deps, operator }) {
    const body = batchApproveBodySchema.safeParse(await readJsonBody(request));
    if (!body.success) return validation();
    return jsonOf(await approveBatch({ deps, operator }, body.data.mediaIds, body.data.reason));
  },
};

export const claimHandler: OpsHandlerDef<IdParams> = {
  name: 'moderation.claim',
  async run({ params, deps, operator }) {
    const p = numericIdParamSchema.safeParse(params);
    if (!p.success) return validation();
    return jsonOf(await claimItem({ deps, operator }, Number(p.data.id)));
  },
};

export const appealsHandler: OpsHandlerDef<NoParams> = {
  name: 'appeals.list',
  async run({ request, deps, operator }) {
    const q = appealsQuerySchema.safeParse(query(request));
    if (!q.success) return validation();
    return jsonOf(await listAppeals({ deps, operator }, q.data));
  },
};

export const appealDecisionHandler: OpsHandlerDef<IdParams> = {
  name: 'appeals.decision',
  async run({ request, params, deps, operator }) {
    const p = numericIdParamSchema.safeParse(params);
    const body = appealDecisionBodySchema.safeParse(await readJsonBody(request));
    if (!p.success || !body.success) return validation();
    return jsonOf(await decideAppeal({ deps, operator }, Number(p.data.id), body.data));
  },
};
