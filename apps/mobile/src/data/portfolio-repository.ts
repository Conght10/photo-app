import { type Json, type MediaKind, type MediaStatus } from '@shotbook/shared';
import type { Db } from '@/lib/supabase';
import { blockedReasonsOf, callRpc, dropValue, failure, type MediaResult } from './media-result';
import type {
  ModerationNotice,
  PortfolioItem,
  PortfolioRepository,
  PortfolioSnapshot,
} from './portfolio-types';

const INCOMING = 'portfolio-incoming';
const PUBLIC = 'portfolio-public';
/** Hiệu lực URL ký xem trước ảnh chờ duyệt (giây). */
const SIGNED_TTL = 3600;

type Row = {
  id: string;
  kind: string;
  status: string;
  category_id: number | null;
  caption: string | null;
  alt_text: string | null;
  sort_order: number;
  reject_code: string | null;
  hidden_by_owner: boolean;
  hidden_by_operator: boolean;
  has_people: boolean;
  width: number | null;
  height: number | null;
  reviewed_at: string | null;
  created_at: string;
};

export function toPortfolioItem(r: Row): PortfolioItem {
  return {
    id: r.id,
    kind: r.kind as MediaKind,
    status: r.status as MediaStatus,
    categoryId: r.category_id,
    caption: r.caption,
    altText: r.alt_text,
    sortOrder: r.sort_order,
    rejectCode: r.reject_code,
    hiddenByOwner: r.hidden_by_owner,
    hiddenByOperator: r.hidden_by_operator,
    hasPeople: r.has_people,
    width: r.width,
    height: r.height,
    reviewedAt: r.reviewed_at,
    createdAt: r.created_at,
  };
}

const str = (v: Json | undefined): string | null => (typeof v === 'string' ? v : null);

export function toNotice(raw: Json): ModerationNotice | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const type = raw['noticeType'];
  const subjectId = str(raw['subjectId']);
  if ((type !== 'media' && type !== 'action') || !subjectId) return null;
  const appeal = raw['appeal'];
  const appealStatus =
    appeal && typeof appeal === 'object' && !Array.isArray(appeal) ? str(appeal['status']) : null;
  return {
    noticeType: type,
    subjectId,
    kind: str(raw['kind']) ?? '',
    reasonCode: str(raw['reasonCode']),
    createdAt: str(raw['createdAt']) ?? '',
    appealable: raw['appealable'] === true,
    appealDeadline: str(raw['appealDeadline']),
    appealStatus,
  };
}

/** Ảnh `portfolio_media` của thợ: đọc qua RLS, ghi qua RPC owner_*, byte qua Storage (docs/28 §3, §5.4). */
export function createSupabasePortfolioRepository(db: Db): PortfolioRepository {
  const owner = async (): Promise<string | null> => {
    const { data } = await db.auth.getSession();
    return data.session?.user.id ?? null;
  };

  return {
    async list(): Promise<MediaResult<PortfolioSnapshot>> {
      try {
        const [media, pub] = await Promise.all([
          db
            .from('portfolio_media')
            .select(
              'id, kind, status, category_id, caption, alt_text, sort_order, reject_code, hidden_by_owner, hidden_by_operator, has_people, width, height, reviewed_at, created_at',
            )
            .order('sort_order')
            .order('created_at'),
          db.from('photographer_public').select('cover_media_id, avatar_media_id').maybeSingle(),
        ]);
        if (media.error || pub.error) return failure('NETWORK');
        return {
          ok: true,
          value: {
            items: media.data.map(toPortfolioItem),
            coverMediaId: pub.data?.cover_media_id ?? null,
            avatarMediaId: pub.data?.avatar_media_id ?? null,
          },
        };
      } catch {
        return failure('NETWORK');
      }
    },

    async createUpload(i) {
      const r = await callRpc(db, 'owner_create_media_upload', {
        p_kind: i.kind,
        p_category_id: i.categoryId,
        p_mime: i.mime,
        p_bytes: i.bytes,
        p_width: i.width,
        p_height: i.height,
        p_sha256: i.sha256,
        p_has_people: i.hasPeople,
        p_subjects_consent: i.subjectsConsent,
      });
      if (!r.ok) return r;
      const mediaId = str(r.value['mediaId']);
      const path = str(r.value['path']);
      return mediaId && path ? { ok: true, value: { mediaId, path } } : failure('VALIDATION');
    },

    async uploadBytes(path, data, mime) {
      try {
        const { error } = await db.storage.from(INCOMING).upload(path, data, { contentType: mime });
        return error ? failure('NETWORK') : { ok: true, value: undefined };
      } catch {
        return failure('NETWORK');
      }
    },

    async finalizeUpload(mediaId) {
      return dropValue(await callRpc(db, 'owner_finalize_media_upload', { p_media_id: mediaId }));
    },

    async previewUrls(items) {
      const urls: Record<string, string> = {};
      const pending: PortfolioItem[] = [];
      for (const it of items) {
        if (it.status === 'approved') {
          urls[it.id] = db.storage.from(PUBLIC).getPublicUrl(`${it.id}/w480.webp`).data.publicUrl;
        } else if (it.status === 'pending_review') {
          pending.push(it);
        }
      }
      const uid = pending.length > 0 ? await owner() : null;
      if (uid) {
        try {
          const paths = pending.map((it) => `${uid}/${it.id}/derived/w480.webp`);
          const { data } = await db.storage.from(INCOMING).createSignedUrls(paths, SIGNED_TTL);
          data?.forEach((entry, i) => {
            const it = pending[i];
            if (it && entry.signedUrl) urls[it.id] = entry.signedUrl;
          });
        } catch {
          /* xem trước là phần thêm: lỗi thì ô ảnh để trống */
        }
      }
      return urls;
    },

    async setCover(mediaId) {
      const r = await callRpc(db, 'owner_set_cover', { p_media_id: mediaId });
      return r.ok ? { ok: true, value: { blockedReasons: blockedReasonsOf(r.value) } } : r;
    },

    async setAvatar(mediaId) {
      return dropValue(await callRpc(db, 'owner_set_avatar', { p_media_id: mediaId }));
    },

    async setHidden(mediaId, hidden) {
      const r = await callRpc(db, 'owner_set_media_hidden', {
        p_media_id: mediaId,
        p_hidden: hidden,
      });
      return r.ok ? { ok: true, value: { blockedReasons: blockedReasonsOf(r.value) } } : r;
    },

    async reorder(orderedIds) {
      return dropValue(await callRpc(db, 'owner_reorder_media', { p_ordered_ids: orderedIds }));
    },

    async update(mediaId, patch) {
      return dropValue(
        await callRpc(db, 'owner_update_media', {
          p_media_id: mediaId,
          p_caption: patch.caption,
          p_category_id: patch.categoryId,
          p_alt_text: patch.altText,
        }),
      );
    },

    async remove(mediaId) {
      const r = await callRpc(db, 'owner_delete_media', { p_media_id: mediaId });
      return r.ok ? { ok: true, value: { blockedReasons: blockedReasonsOf(r.value) } } : r;
    },

    async listNotices() {
      const r = await callRpc(db, 'owner_list_moderation_notices', { p_limit: 20 });
      if (!r.ok) return r;
      const items = r.value['items'];
      const list = Array.isArray(items)
        ? items.map(toNotice).filter((n): n is ModerationNotice => n !== null)
        : [];
      return { ok: true, value: list };
    },

    async appeal(mediaId, body, evidencePath) {
      return dropValue(
        await callRpc(db, 'owner_appeal_media', {
          p_media_id: mediaId,
          p_body: body,
          p_evidence_path: evidencePath ?? null,
        }),
      );
    },
  };
}
