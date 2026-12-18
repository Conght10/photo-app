import { validateUploadMeta, type MediaKind } from '@shotbook/shared';
import { failure, type MediaResult } from './media-result';
import type { PortfolioRepository, PreparedPhoto } from './portfolio-types';

/** Một ảnh trong đợt tải; `mediaId`/`path` có sau bước 2 để thử lại không phải tạo hàng mới. */
export type UploadJob = {
  photo: PreparedPhoto;
  kind: MediaKind;
  categoryId: number | null;
  hasPeople: boolean;
  subjectsConsent: boolean;
  mediaId?: string;
  path?: string;
  /** Đã đưa byte lên Storage (retry chỉ cần finalize). */
  uploaded?: boolean;
};

export type UploadStep = 'creating' | 'uploading' | 'finalizing' | 'done';

/**
 * UC-T03 bước 2–5 cho MỘT ảnh: kiểm tại máy (validateUploadMeta) → owner_create_media_upload → tải byte →
 * owner_finalize_media_upload. Cập nhật `job` tại chỗ nên gọi lại sau lỗi mạng sẽ tiếp tục từ bước dở.
 * Lỗi của một ảnh không ném: trả MediaResult để màn xử lý theo ảnh (FEATURE_DISABLED… dừng cả đợt do màn quyết định).
 */
export async function runUpload(
  repo: PortfolioRepository,
  job: UploadJob,
  onStep?: (step: UploadStep) => void,
): Promise<MediaResult<{ mediaId: string }>> {
  const { photo } = job;
  if (!job.mediaId || !job.path) {
    const meta = validateUploadMeta({
      kind: job.kind,
      mime: photo.mime,
      bytes: photo.byteLength,
      width: photo.width,
      height: photo.height,
      sha256: photo.sha256,
      hasPeople: job.hasPeople,
      subjectsConsent: job.subjectsConsent,
    });
    if (!meta.ok) {
      return meta.error === 'VALIDATION'
        ? failure('VALIDATION', meta.detail)
        : failure('NOT_ELIGIBLE', undefined, meta.codes);
    }
    onStep?.('creating');
    const created = await repo.createUpload({
      kind: job.kind,
      categoryId: job.kind === 'avatar' ? null : job.categoryId,
      mime: photo.mime,
      bytes: photo.byteLength,
      width: photo.width,
      height: photo.height,
      sha256: photo.sha256,
      hasPeople: job.hasPeople,
      subjectsConsent: job.hasPeople && job.subjectsConsent,
    });
    if (!created.ok) return created;
    job.mediaId = created.value.mediaId;
    job.path = created.value.path;
  }
  if (!job.uploaded) {
    onStep?.('uploading');
    const sent = await repo.uploadBytes(job.path, photo.data, photo.mime);
    if (!sent.ok) return sent;
    job.uploaded = true;
  }
  onStep?.('finalizing');
  const fin = await repo.finalizeUpload(job.mediaId);
  if (!fin.ok) return fin;
  onStep?.('done');
  return { ok: true, value: { mediaId: job.mediaId } };
}

/** Huỷ một ảnh đã tạo hàng nhưng chưa xong: xoá hàng (owner_delete_media) để không chiếm chỗ 60 ảnh. */
export async function cancelUpload(repo: PortfolioRepository, job: UploadJob): Promise<void> {
  if (job.mediaId) await repo.remove(job.mediaId);
}
