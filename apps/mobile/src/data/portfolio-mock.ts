import { MEDIA_LIMITS, isModerationRejectCode } from '@shotbook/shared';
import { failure, okVoid, type MediaResult } from './media-result';
import type {
  ModerationNotice,
  PortfolioItem,
  PortfolioRepository,
  PortfolioSnapshot,
} from './portfolio-types';

let seq = 0;
const NOW = () => new Date().toISOString();

const seedItem = (
  over: Partial<PortfolioItem> & Pick<PortfolioItem, 'id' | 'status'>,
): PortfolioItem => ({
  kind: 'sample',
  categoryId: null,
  caption: null,
  altText: null,
  sortOrder: 0,
  rejectCode: null,
  hiddenByOwner: false,
  hiddenByOperator: false,
  hasPeople: false,
  width: 2000,
  height: 1500,
  reviewedAt: null,
  createdAt: NOW(),
  ...over,
});

export function initialPortfolio(): PortfolioSnapshot {
  return {
    items: [
      seedItem({ id: 'm-1', status: 'approved', sortOrder: 0, reviewedAt: NOW() }),
      seedItem({ id: 'm-2', status: 'pending_review', sortOrder: 1 }),
    ],
    coverMediaId: null,
    avatarMediaId: null,
  };
}

/**
 * Ảnh trong bộ nhớ cho chế độ mock/test. Mô phỏng quy tắc của RPC (60 ảnh, trùng sha256, đồng ý khi có người,
 * cờ PHOTO_UPLOAD_ENABLED). Không có kiểm duyệt thật: `decide` là công cụ test/demo thay cho vận hành.
 */
export function createMockPortfolioRepository(seed: () => PortfolioSnapshot = initialPortfolio) {
  let db = seed();
  let uploadEnabled = true;
  const sha = new Map<string, string>();
  const appealed = new Set<string>();
  const live = () => db.items.filter((i) => i.status !== 'removed');
  const find = (id: string) => live().find((i) => i.id === id);
  const patch = (id: string, p: Partial<PortfolioItem>) => {
    db = { ...db, items: db.items.map((i) => (i.id === id ? { ...i, ...p } : i)) };
  };

  const repo: PortfolioRepository = {
    list: async () => ({ ok: true, value: { ...db, items: live().map((i) => ({ ...i })) } }),

    async createUpload(i) {
      if (!uploadEnabled) return failure('FORBIDDEN', 'FEATURE_DISABLED');
      if (i.hasPeople && !i.subjectsConsent)
        return failure('NOT_ELIGIBLE', undefined, ['CONSENT_REQUIRED']);
      if (
        i.kind === 'sample' &&
        live().filter((m) => m.kind === 'sample' && m.status !== 'rejected').length >=
          MEDIA_LIMITS.maxSamples
      ) {
        return failure('LIMIT_REACHED', 'MAX_SAMPLES');
      }
      if ([...sha.values()].includes(i.sha256)) return failure('ALREADY_EXISTS');
      const id = `mock-${Date.now().toString(36)}-${seq++}`;
      sha.set(id, i.sha256);
      db = {
        ...db,
        items: [
          ...db.items,
          seedItem({
            id,
            kind: i.kind,
            status: 'uploading',
            categoryId: i.categoryId,
            hasPeople: i.hasPeople,
            width: i.width,
            height: i.height,
            sortOrder: db.items.length,
          }),
        ],
      };
      return { ok: true, value: { mediaId: id, path: `mock-owner/${id}/original.jpg` } };
    },

    uploadBytes: async () => okVoid,

    async finalizeUpload(mediaId) {
      const m = find(mediaId);
      if (!m) return failure('NOT_FOUND');
      if (m.status !== 'uploading') return failure('INVALID_TRANSITION');
      patch(mediaId, { status: 'pending_review' });
      return okVoid;
    },

    previewUrls: async () => ({}),

    async setCover(id) {
      const m = find(id);
      if (!m) return failure('NOT_FOUND');
      if (m.kind !== 'sample' || m.status !== 'approved' || m.hiddenByOwner || m.hiddenByOperator) {
        return failure('NOT_ELIGIBLE', undefined, ['MEDIA_NOT_APPROVED']);
      }
      db = { ...db, coverMediaId: id };
      return { ok: true, value: { blockedReasons: [] } };
    },

    async setAvatar(id) {
      const m = find(id);
      if (!m) return failure('NOT_FOUND');
      if (m.kind !== 'avatar' || m.status !== 'approved') {
        return failure('NOT_ELIGIBLE', undefined, ['MEDIA_NOT_APPROVED']);
      }
      db = { ...db, avatarMediaId: id };
      return okVoid;
    },

    async setHidden(id, hidden) {
      const m = find(id);
      if (!m || m.status !== 'approved') return failure('NOT_FOUND');
      patch(id, { hiddenByOwner: hidden });
      return { ok: true, value: { blockedReasons: [] } };
    },

    async reorder(ids) {
      const known = new Set(live().map((i) => i.id));
      if (new Set(ids).size !== ids.length || ids.some((id) => !known.has(id)))
        return failure('VALIDATION');
      db = {
        ...db,
        items: db.items.map((i) =>
          ids.includes(i.id) ? { ...i, sortOrder: ids.indexOf(i.id) } : i,
        ),
      };
      return okVoid;
    },

    async update(id, p) {
      const m = find(id);
      if (!m) return failure('NOT_FOUND');
      if (m.kind === 'avatar' && p.categoryId !== null) return failure('VALIDATION');
      patch(id, { caption: p.caption, categoryId: p.categoryId, altText: p.altText });
      return okVoid;
    },

    async remove(id) {
      const m = find(id);
      if (!m) return failure('NOT_FOUND');
      const wasCover = db.coverMediaId === id;
      patch(id, { status: 'removed' });
      sha.delete(id);
      db = {
        ...db,
        coverMediaId: db.coverMediaId === id ? null : db.coverMediaId,
        avatarMediaId: db.avatarMediaId === id ? null : db.avatarMediaId,
      };
      return { ok: true, value: { blockedReasons: wasCover ? ['COVER_APPROVED'] : [] } };
    },

    async listNotices() {
      const now = Date.now();
      const list: ModerationNotice[] = live()
        .filter((m) => m.status === 'rejected' && isModerationRejectCode(m.rejectCode))
        .map((m) => ({
          noticeType: 'media',
          subjectId: m.id,
          kind: 'media_rejected',
          reasonCode: m.rejectCode,
          createdAt: m.reviewedAt ?? NOW(),
          appealable:
            !appealed.has(m.id) &&
            now - Date.parse(m.reviewedAt ?? NOW()) < MEDIA_LIMITS.appealWindowDays * 86_400_000,
          appealDeadline: null,
          appealStatus: appealed.has(m.id) ? 'open' : null,
        }));
      return { ok: true, value: list } satisfies MediaResult<ModerationNotice[]>;
    },

    async appeal(id) {
      const m = find(id);
      if (!m || m.status !== 'rejected' || !isModerationRejectCode(m.rejectCode))
        return failure('NOT_FOUND');
      if (appealed.has(id)) return failure('ALREADY_EXISTS');
      if (
        !m.reviewedAt ||
        Date.now() - Date.parse(m.reviewedAt) > MEDIA_LIMITS.appealWindowDays * 86_400_000
      ) {
        return failure('WINDOW_CLOSED');
      }
      appealed.add(id);
      return okVoid;
    },
  };

  return {
    repo,
    snapshot: () => db,
    reset() {
      db = seed();
      sha.clear();
      appealed.clear();
      uploadEnabled = true;
    },
    /** Mô phỏng cờ PHOTO_UPLOAD_ENABLED của server (mặc định server: TẮT; mock mặc định BẬT để demo). */
    setUploadEnabled(on: boolean) {
      uploadEnabled = on;
    },
    /** Thay cho vận hành duyệt/từ chối (admin_decide_media). */
    decide(id: string, result: 'approved' | 'rejected', rejectCode?: string) {
      patch(id, {
        status: result,
        rejectCode: result === 'rejected' ? (rejectCode ?? 'P03') : null,
        reviewedAt: NOW(),
      });
    },
    replace(next: PortfolioSnapshot) {
      db = next;
    },
  };
}
