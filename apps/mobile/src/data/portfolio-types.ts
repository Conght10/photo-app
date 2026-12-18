import type { MediaKind, MediaMime, MediaStatus } from '@shotbook/shared';
import type { MediaResult } from './media-result';

/** Một hàng `portfolio_media` của chính thợ (RLS: không gồm `removed`). */
export type PortfolioItem = {
  id: string;
  kind: MediaKind;
  status: MediaStatus;
  categoryId: number | null;
  caption: string | null;
  altText: string | null;
  sortOrder: number;
  rejectCode: string | null;
  hiddenByOwner: boolean;
  hiddenByOperator: boolean;
  hasPeople: boolean;
  width: number | null;
  height: number | null;
  reviewedAt: string | null;
  createdAt: string;
};

export type PortfolioSnapshot = {
  items: PortfolioItem[];
  coverMediaId: string | null;
  avatarMediaId: string | null;
};

/** Ảnh đã thu nhỏ/mã hoá ở máy, sẵn sàng tải lên. `bytes` là nội dung tệp cuối (sha256 tính trên đúng nó). */
export type PreparedPhoto = {
  uri: string;
  mime: MediaMime;
  width: number;
  height: number;
  byteLength: number;
  sha256: string;
  data: ArrayBuffer;
};

export type CreateUploadInput = {
  kind: MediaKind;
  categoryId: number | null;
  mime: MediaMime;
  bytes: number;
  width: number;
  height: number;
  sha256: string;
  hasPeople: boolean;
  subjectsConsent: boolean;
};

export type ModerationNotice = {
  noticeType: 'media' | 'action';
  subjectId: string;
  kind: string;
  reasonCode: string | null;
  createdAt: string;
  appealable: boolean;
  appealDeadline: string | null;
  appealStatus: string | null;
};

export type MediaPatch = {
  caption: string | null;
  categoryId: number | null;
  altText: string | null;
};

export interface PortfolioRepository {
  list(): Promise<MediaResult<PortfolioSnapshot>>;
  /** Bước 2: tạo hàng `uploading`. */
  createUpload(input: CreateUploadInput): Promise<MediaResult<{ mediaId: string; path: string }>>;
  /** Bước 3: đưa byte lên `portfolio-incoming` tại `path`. */
  uploadBytes(path: string, data: ArrayBuffer, mime: MediaMime): Promise<MediaResult>;
  /** Bước 4: `uploading` → `processing`. */
  finalizeUpload(mediaId: string): Promise<MediaResult>;
  /** URL xem trước (đã duyệt: công khai; còn lại: URL ký của bản w480 trong `portfolio-incoming`). Thiếu = không có. */
  previewUrls(items: readonly PortfolioItem[]): Promise<Record<string, string>>;
  setCover(mediaId: string): Promise<MediaResult<{ blockedReasons: string[] }>>;
  setAvatar(mediaId: string): Promise<MediaResult>;
  setHidden(mediaId: string, hidden: boolean): Promise<MediaResult<{ blockedReasons: string[] }>>;
  reorder(orderedIds: string[]): Promise<MediaResult>;
  update(mediaId: string, patch: MediaPatch): Promise<MediaResult>;
  remove(mediaId: string): Promise<MediaResult<{ blockedReasons: string[] }>>;
  listNotices(): Promise<MediaResult<ModerationNotice[]>>;
  appeal(mediaId: string, body: string, evidencePath?: string): Promise<MediaResult>;
}
