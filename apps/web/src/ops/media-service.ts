import { DERIVED_WIDTHS, incomingDerivedPath, publicMediaPath } from '@shotbook/shared';
import { z } from 'zod';
import {
  FLAGGED_FOR_BATCH,
  appealsResultSchema,
  mediaReviewSchema,
  queueResultSchema,
  type AppealsPage,
  type MediaReview,
  type QueuePage,
} from './media-types';
import { isRpcOk, opsFail, opsOk, rpcFailure, type OpsResult } from './result';
import type { MediaDecisionBody } from './schemas';
import type { Operator, OpsDeps } from './types';

/** TTL URL ký cho ảnh duyệt (ADR-024 / 27 §3.3: ≤ 5 phút). */
export const PREVIEW_TTL_SECONDS = 300;
export const QUEUE_PAGE_SIZE = 30;
const INCOMING = 'portfolio-incoming';
const PUBLIC = 'portfolio-public';

type Ctx = { deps: OpsDeps; operator: Operator };

function parsed<T>(schema: z.ZodType<T>, raw: unknown): OpsResult<T> {
  if (!isRpcOk(raw)) return rpcFailure(raw);
  const r = schema.safeParse(raw);
  return r.success ? opsOk(r.data) : opsFail('INTERNAL');
}

export async function listQueue(
  { deps, operator }: Ctx,
  q: { cursor: number; onlyUnflagged: boolean },
): Promise<OpsResult<QueuePage>> {
  // 'open' = pending + claimed: người khác đang giữ vẫn thấy được. RPC đã sắp priority desc (cờ DUP_OTHER_OWNER) rồi cũ nhất trước.
  const raw = await deps.rpc('admin_list_moderation_queue', {
    p_type: 'media',
    p_status: 'open',
    p_only_unflagged: q.onlyUnflagged,
    p_cursor: q.cursor,
    p_limit: QUEUE_PAGE_SIZE,
    p_actor: operator.uid,
  });
  return parsed(queueResultSchema, raw);
}

export async function claimItem(
  { deps, operator }: Ctx,
  itemId: number,
): Promise<OpsResult<{ itemId: number }>> {
  const raw = await deps.rpc('admin_claim_moderation_item', {
    p_item_id: itemId,
    p_actor: operator.uid,
  });
  return parsed(z.object({ itemId: z.number() }), raw);
}

export async function getMediaReview(
  { deps, operator }: Ctx,
  mediaId: string,
): Promise<OpsResult<MediaReview>> {
  const raw = await deps.rpc('admin_get_media_review', {
    p_media_id: mediaId,
    p_actor: operator.uid,
  });
  return parsed(mediaReviewSchema, raw);
}

/** Cấp URL ký ≤ 5 phút. RPC ghi audit `media_preview_viewed` TRƯỚC khi ký, nên không có lượt xem nào không có dấu vết. */
export async function issuePreview(
  { deps, operator }: Ctx,
  mediaId: string,
): Promise<OpsResult<{ url: string; expiresIn: number }>> {
  const raw = await deps.rpc('admin_issue_media_preview', {
    p_media_id: mediaId,
    p_actor: operator.uid,
  });
  const r = parsed(
    z.object({ ownerId: z.string(), bucket: z.literal(INCOMING), path: z.string() }),
    raw,
  );
  if (!r.ok) return r;
  const url = await deps.storage.signedUrl(r.data.bucket, r.data.path, PREVIEW_TTL_SECONDS);
  return url
    ? opsOk({ url, expiresIn: PREVIEW_TTL_SECONDS })
    : opsFail('NOT_FOUND', 'FILES_PURGED');
}

/** Sao chép 3 cỡ `derived` sang bucket công khai (điều kiện của RPC duyệt). Trả đường dẫn đã ghi, hoặc null nếu hỏng. */
async function copyToPublic(
  deps: OpsDeps,
  ownerId: string,
  mediaId: string,
): Promise<string[] | null> {
  const written: string[] = [];
  for (const w of DERIVED_WIDTHS) {
    const dst = publicMediaPath(mediaId, w);
    const ok = await deps.storage.copy(
      INCOMING,
      incomingDerivedPath(ownerId, mediaId, w),
      PUBLIC,
      dst,
    );
    if (!ok) {
      await deps.storage.remove(PUBLIC, written);
      return null;
    }
    written.push(dst);
  }
  return written;
}

/** Duyệt/Từ chối một ảnh. Duyệt: chỉ ảnh `pending_review`; sao chép sang bucket công khai rồi mới gọi RPC; RPC lỗi → gỡ bản đã sao chép. */
export async function decideMedia(
  ctx: Ctx,
  mediaId: string,
  body: MediaDecisionBody,
): Promise<OpsResult<{ status: string }>> {
  const { deps, operator } = ctx;
  if (body.decision === 'reject') {
    const raw = await deps.rpc('admin_decide_media', {
      p_media_id: mediaId,
      p_decision: 'reject',
      p_reason_code: body.reasonCode,
      p_note: body.note ?? null,
      p_actor: operator.uid,
      p_reason: body.reason,
    });
    return parsed(z.object({ status: z.string() }), raw);
  }

  const review = await getMediaReview(ctx, mediaId);
  if (!review.ok) return review;
  if (review.data.media.status !== 'pending_review') return opsFail('INVALID_TRANSITION');
  const written = await copyToPublic(deps, review.data.owner.id, mediaId);
  if (!written) return opsFail('INTERNAL', 'COPY_FAILED');

  const raw = await deps.rpc('admin_decide_media', {
    p_media_id: mediaId,
    p_decision: 'approve',
    p_reason_code: null,
    p_note: null,
    p_actor: operator.uid,
    p_reason: body.reason,
  });
  const result = parsed(z.object({ status: z.string() }), raw);
  if (!result.ok) await deps.storage.remove(PUBLIC, written);
  return result;
}

export type BatchEntry = { mediaId: string; ok: boolean; error?: string };

/**
 * Duyệt hàng loạt (X25): chỉ approve, ≤ 50. Ảnh có cờ người/nghi trùng KHÔNG được sao chép sang bucket công khai (bucket công khai
 * đọc được không cần quyền) và bị báo `FLAGGED`; DB cũng tự bỏ qua lần nữa. Phần tử lỗi không huỷ phần tử khác.
 */
export async function approveBatch(
  ctx: Ctx,
  mediaIds: string[],
  reason: string,
): Promise<OpsResult<{ results: BatchEntry[] }>> {
  const { deps, operator } = ctx;
  const results = new Map<string, BatchEntry>();
  const copies = new Map<string, string[]>();

  for (const id of mediaIds) {
    const review = await getMediaReview(ctx, id);
    if (!review.ok) {
      results.set(id, { mediaId: id, ok: false, error: review.code });
    } else if (review.data.media.status !== 'pending_review') {
      results.set(id, { mediaId: id, ok: false, error: 'INVALID_TRANSITION' });
    } else if (
      (review.data.item?.flags ?? []).some((f) =>
        (FLAGGED_FOR_BATCH as readonly string[]).includes(f),
      )
    ) {
      results.set(id, { mediaId: id, ok: false, error: 'FLAGGED' });
    } else {
      const written = await copyToPublic(deps, review.data.owner.id, id);
      if (written) copies.set(id, written);
      else results.set(id, { mediaId: id, ok: false, error: 'COPY_FAILED' });
    }
  }

  const eligible = [...copies.keys()];
  if (eligible.length > 0) {
    const raw = await deps.rpc('admin_decide_media_batch', {
      p_items: eligible.map((mediaId) => ({ mediaId })),
      p_decision: 'approve',
      p_actor: operator.uid,
      p_reason: reason,
    });
    const parsedBatch = parsed(
      z.object({
        results: z.array(
          z.object({ mediaId: z.string(), ok: z.boolean(), error: z.string().optional() }),
        ),
      }),
      raw,
    );
    if (!parsedBatch.ok) {
      for (const paths of copies.values()) await deps.storage.remove(PUBLIC, paths);
      return parsedBatch;
    }
    for (const r of parsedBatch.data.results) {
      results.set(
        r.mediaId,
        r.error
          ? { mediaId: r.mediaId, ok: r.ok, error: r.error }
          : { mediaId: r.mediaId, ok: r.ok },
      );
      const paths = copies.get(r.mediaId);
      if (!r.ok && paths) await deps.storage.remove(PUBLIC, paths);
    }
  }
  return opsOk({
    results: mediaIds.map((id) => results.get(id) ?? { mediaId: id, ok: false, error: 'INTERNAL' }),
  });
}

export async function listAppeals(
  { deps, operator }: Ctx,
  q: { status: 'open' | 'upheld' | 'rejected' | 'all'; cursor: number },
): Promise<OpsResult<AppealsPage>> {
  const raw = await deps.rpc('admin_list_appeals', {
    p_status: q.status,
    p_cursor: q.cursor,
    p_limit: QUEUE_PAGE_SIZE,
    p_actor: operator.uid,
  });
  return parsed(appealsResultSchema, raw);
}

export async function decideAppeal(
  ctx: Ctx,
  appealId: number,
  body: {
    decision: 'upheld' | 'rejected';
    reasonCode: string;
    reason: string;
    forceSameActor?: boolean | undefined;
  },
): Promise<OpsResult<{ status: string }>> {
  const { deps, operator } = ctx;
  // Khiếu nại thắng đưa ảnh về approved ⇒ phải có bản công khai như khi duyệt thường. Đối tượng do SERVER tra, không tin client.
  let written: string[] | null = null;
  if (body.decision === 'upheld') {
    const subject = parsed(
      z.object({
        subjectType: z.enum(['media', 'action']),
        status: z.string(),
        mediaId: z.string().optional(),
        ownerId: z.string().optional(),
      }),
      await deps.rpc('admin_get_appeal_subject', { p_appeal_id: appealId, p_actor: operator.uid }),
    );
    if (!subject.ok) return subject;
    if (subject.data.subjectType === 'media' && subject.data.mediaId && subject.data.ownerId) {
      written = await copyToPublic(deps, subject.data.ownerId, subject.data.mediaId);
      if (!written) return opsFail('INTERNAL', 'COPY_FAILED');
    }
  }
  const raw = await deps.rpc('admin_decide_appeal', {
    p_appeal_id: appealId,
    p_decision: body.decision,
    p_reason_code: body.reasonCode,
    p_reason: body.reason,
    p_actor: operator.uid,
    p_force_same_actor: operator.role === 'admin' && body.forceSameActor === true,
  });
  const result = parsed(z.object({ status: z.string() }), raw);
  if (!result.ok && written) await deps.storage.remove(PUBLIC, written);
  return result;
}
