/**
 * Ảnh mẫu + avatar (docs/28 §2.8, §3, §5.4): giới hạn, quy ước đường dẫn, kiểm tra đầu vào và schema zod cho các RPC owner_*.
 * Logic thuần — khớp ràng buộc/hằng số trong migration 20261219000006..10 và dùng chung cho app, web, Edge Function.
 */
import { z } from 'zod';

export const MEDIA_LIMITS = {
  /** D5: tối đa ảnh mẫu còn sống / thợ (đếm cả ảnh chờ duyệt, không đếm rejected/removed). */
  maxSamples: 60,
  /** Điều kiện Khám phá SAMPLES_MIN (không tính ảnh bìa). */
  minSamplesForDiscovery: 6,
  maxUploadsPerDay: 30,
  maxBytes: 10 * 1024 * 1024,
  minLongEdgeSample: 1200,
  /** Avatar nhỏ hơn ảnh mẫu (docs/28 để ngỏ; chọn 480 = cỡ w480 nhỏ nhất). */
  minLongEdgeAvatar: 480,
  maxLongEdge: 6000,
  /** Từ chối ảnh > 24 MP bằng kích thước đọc từ header, trước khi giải mã (docs/28 §3.4). */
  maxMegapixels: 24,
  /** Tệp WebP trong bucket công khai ≤ 2 MiB. */
  maxPublicFileBytes: 2 * 1024 * 1024,
  maxPendingAvatars: 3,
  maxRegions: 5,
  maxCategories: 4,
  maxStyles: 3,
  taglineMax: 80,
  captionMax: 120,
  altTextMax: 200,
  appealBodyMax: 500,
  appealWindowDays: 14,
  /** Ngưỡng khoảng cách Hamming dHash để gắn cờ DUP_OTHER_OWNER (BR-62). */
  phashDupThreshold: 6,
} as const;

export const DERIVED_WIDTHS = [480, 1080, 1920] as const;
export type DerivedWidth = (typeof DERIVED_WIDTHS)[number];

export const MEDIA_KINDS = ['sample', 'avatar'] as const;
export type MediaKind = (typeof MEDIA_KINDS)[number];

export const MEDIA_MIME_EXT = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
} as const;
export type MediaMime = keyof typeof MEDIA_MIME_EXT;

export const MEDIA_STATUSES = [
  'uploading',
  'processing',
  'pending_review',
  'approved',
  'rejected',
  'removed',
] as const;
export type MediaStatus = (typeof MEDIA_STATUSES)[number];

/** Mã từ chối kiểm duyệt hiển thị cho thợ (docs/27 §4.2). */
export const MODERATION_REJECT_CODES = [
  'P01',
  'P02',
  'P03',
  'P04',
  'P05',
  'P06',
  'P07',
  'P08',
  'P09',
] as const;
/** Mã lỗi kỹ thuật do media-process (không phải quyết định kiểm duyệt, không khiếu nại được). */
export const TECHNICAL_REJECT_CODES = [
  'NOT_IMAGE',
  'TOO_LARGE',
  'TOO_SMALL',
  'ANIMATED',
  'HASH_MISMATCH',
  'PROCESS_FAILED',
] as const;
export type TechnicalRejectCode = (typeof TECHNICAL_REJECT_CODES)[number];

export function isModerationRejectCode(code: string | null | undefined): boolean {
  return typeof code === 'string' && (MODERATION_REJECT_CODES as readonly string[]).includes(code);
}

/** Có thể khiếu nại: bị từ chối bởi kiểm duyệt (P01..P09), trong 14 ngày kể từ lúc duyệt, chưa khiếu nại. */
export function canAppealMedia(
  media: { status: string; rejectCode: string | null; reviewedAt: string | null },
  alreadyAppealed: boolean,
  now: Date,
): boolean {
  if (alreadyAppealed || media.status !== 'rejected' || !isModerationRejectCode(media.rejectCode)) return false;
  if (!media.reviewedAt) return false;
  const reviewed = Date.parse(media.reviewedAt);
  if (Number.isNaN(reviewed)) return false;
  return now.getTime() - reviewed <= MEDIA_LIMITS.appealWindowDays * 86_400_000;
}

// ---------------------------------------------------------------- đường dẫn (docs/28 §3.2)
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function assertUuid(v: string, name: string): void {
  if (!UUID.test(v)) throw new Error(`INVALID_${name}`);
}

export function extForMime(mime: string): string | null {
  return Object.hasOwn(MEDIA_MIME_EXT, mime) ? MEDIA_MIME_EXT[mime as MediaMime] : null;
}

/** `portfolio-incoming`: `{owner}/{media}/original.{ext}` (khớp owner_create_media_upload). */
export function incomingOriginalPath(ownerId: string, mediaId: string, mime: string): string {
  assertUuid(ownerId, 'OWNER_ID');
  assertUuid(mediaId, 'MEDIA_ID');
  const ext = extForMime(mime);
  if (!ext) throw new Error('INVALID_MIME');
  return `${ownerId}/${mediaId}/original.${ext}`;
}

/** `portfolio-incoming`: `{owner}/{media}/derived/w{N}.webp` (media-process ghi). */
export function incomingDerivedPath(ownerId: string, mediaId: string, width: DerivedWidth): string {
  assertUuid(ownerId, 'OWNER_ID');
  assertUuid(mediaId, 'MEDIA_ID');
  return `${ownerId}/${mediaId}/derived/w${width}.webp`;
}

/** Thư mục bằng chứng khiếu nại: `{owner}/{media}/evidence.{ext}` trong `portfolio-incoming`. */
export function incomingEvidencePath(ownerId: string, mediaId: string, mime: string): string {
  assertUuid(ownerId, 'OWNER_ID');
  assertUuid(mediaId, 'MEDIA_ID');
  const ext = extForMime(mime);
  if (!ext) throw new Error('INVALID_MIME');
  return `${ownerId}/${mediaId}/evidence.${ext}`;
}

/** `portfolio-public`: `{media}/w{N}.webp` — không chứa owner_id. */
export function publicMediaPath(mediaId: string, width: DerivedWidth): string {
  assertUuid(mediaId, 'MEDIA_ID');
  return `${mediaId}/w${width}.webp`;
}

/** URL công khai: `{STORAGE_PUBLIC_URL}/portfolio-public/{media}/w{N}.webp`. */
export function publicMediaUrl(storagePublicUrl: string, mediaId: string, width: DerivedWidth): string {
  return `${storagePublicUrl.replace(/\/+$/, '')}/portfolio-public/${publicMediaPath(mediaId, width)}`;
}

/** Bản chọn theo bề rộng hiển thị (px thiết bị): nhỏ nhất đủ phủ, tối đa 1920. */
export function pickDerivedWidth(targetPx: number): DerivedWidth {
  for (const w of DERIVED_WIDTHS) if (targetPx <= w) return w;
  return DERIVED_WIDTHS[DERIVED_WIDTHS.length - 1] as DerivedWidth;
}

/** Cỡ bản thu nhỏ theo bề rộng đích, giữ tỉ lệ, không phóng to. */
export function derivedSize(
  width: number,
  height: number,
  targetWidth: number,
): { width: number; height: number } {
  if (!(width > 0) || !(height > 0) || !(targetWidth > 0)) throw new Error('INVALID_SIZE');
  if (width <= targetWidth) return { width: Math.round(width), height: Math.round(height) };
  return { width: targetWidth, height: Math.max(1, Math.round((height * targetWidth) / width)) };
}

// ---------------------------------------------------------------- kiểm tra đầu vào (khớp owner_create_media_upload)
export type UploadMetaInput = {
  kind: string;
  mime: string;
  bytes: number;
  width: number;
  height: number;
  sha256: string;
  hasPeople?: boolean;
  subjectsConsent?: boolean;
};
export type UploadMetaResult =
  | { ok: true }
  | { ok: false; error: 'VALIDATION'; detail: 'FILE_TYPE' | 'FILE_TOO_LARGE' | 'IMAGE_TOO_SMALL' | 'INVALID' }
  | { ok: false; error: 'NOT_ELIGIBLE'; codes: ['CONSENT_REQUIRED'] };

export function validateUploadMeta(i: UploadMetaInput): UploadMetaResult {
  if (!MEDIA_KINDS.includes(i.kind as MediaKind) || !/^[0-9a-f]{64}$/i.test(i.sha256)) {
    return { ok: false, error: 'VALIDATION', detail: 'INVALID' };
  }
  if (!Number.isInteger(i.bytes) || !Number.isInteger(i.width) || !Number.isInteger(i.height) || i.width < 1 || i.height < 1) {
    return { ok: false, error: 'VALIDATION', detail: 'INVALID' };
  }
  if (extForMime(i.mime) === null) return { ok: false, error: 'VALIDATION', detail: 'FILE_TYPE' };
  if (i.bytes < 1 || i.bytes > MEDIA_LIMITS.maxBytes) return { ok: false, error: 'VALIDATION', detail: 'FILE_TOO_LARGE' };
  const long = Math.max(i.width, i.height);
  if (long > MEDIA_LIMITS.maxLongEdge) return { ok: false, error: 'VALIDATION', detail: 'FILE_TOO_LARGE' };
  const min = i.kind === 'avatar' ? MEDIA_LIMITS.minLongEdgeAvatar : MEDIA_LIMITS.minLongEdgeSample;
  if (long < min) return { ok: false, error: 'VALIDATION', detail: 'IMAGE_TOO_SMALL' };
  if (i.hasPeople && !i.subjectsConsent) return { ok: false, error: 'NOT_ELIGIBLE', codes: ['CONSENT_REQUIRED'] };
  return { ok: true };
}

// ---------------------------------------------------------------- schema zod cho RPC (camelCase → p_*)
const sha256 = z.string().regex(/^[0-9a-f]{64}$/i);

export const createMediaUploadSchema = z.object({
  kind: z.enum(MEDIA_KINDS),
  categoryId: z.number().int().positive().nullable().default(null),
  mime: z.enum(['image/jpeg', 'image/png', 'image/webp']),
  bytes: z.number().int().min(1).max(MEDIA_LIMITS.maxBytes),
  width: z.number().int().min(1).max(MEDIA_LIMITS.maxLongEdge),
  height: z.number().int().min(1).max(MEDIA_LIMITS.maxLongEdge),
  sha256,
  hasPeople: z.boolean().default(false),
  subjectsConsent: z.boolean().default(false),
});
export type CreateMediaUploadInput = z.input<typeof createMediaUploadSchema>;

export const updatePublicProfileSchema = z.object({
  tagline: z.string().trim().max(MEDIA_LIMITS.taglineMax).nullable(),
  styleSlugs: z.array(z.string().min(1).max(40)).max(MEDIA_LIMITS.maxStyles),
  yearsExperience: z.number().int().min(0).max(60).nullable(),
});

export const setRegionsSchema = z
  .object({
    regionIds: z.array(z.number().int().positive()).min(1).max(MEDIA_LIMITS.maxRegions),
    primaryId: z.number().int().positive(),
  })
  .refine((v) => new Set(v.regionIds).size === v.regionIds.length && v.regionIds.includes(v.primaryId));

export const setCategoriesSchema = z.object({
  categoryIds: z
    .array(z.number().int().positive())
    .min(1)
    .max(MEDIA_LIMITS.maxCategories)
    .refine((a) => new Set(a).size === a.length),
});

export const updateMediaSchema = z.object({
  mediaId: z.string().regex(UUID),
  caption: z.string().trim().max(MEDIA_LIMITS.captionMax).nullable(),
  categoryId: z.number().int().positive().nullable(),
  altText: z.string().trim().max(MEDIA_LIMITS.altTextMax).nullable(),
});

export const reorderMediaSchema = z.object({
  orderedIds: z
    .array(z.string().regex(UUID))
    .max(200)
    .refine((a) => new Set(a).size === a.length),
});

export const appealMediaSchema = z.object({
  mediaId: z.string().regex(UUID),
  body: z.string().trim().min(1).max(MEDIA_LIMITS.appealBodyMax),
  evidencePath: z.string().max(300).nullable().default(null),
});

/** Kết quả một job media-process gửi cho system_complete_media_job. */
export const mediaJobResultSchema = z.discriminatedUnion('ok', [
  z.object({
    id: z.string().regex(UUID),
    ok: z.literal(true),
    width: z.number().int().min(1).max(32767),
    height: z.number().int().min(1).max(32767),
    /** dHash 64-bit có dấu, dạng chuỗi thập phân (bigint không đi qua JSON number an toàn). */
    phash: z.string().regex(/^-?[0-9]{1,19}$/),
    blurhash: z.string().min(6).max(40),
    originalDeleted: z.boolean(),
  }),
  z.object({
    id: z.string().regex(UUID),
    ok: z.literal(false),
    error: z.string().regex(/^[A-Za-z0-9_]{1,40}$/),
    originalDeleted: z.boolean().optional(),
  }),
]);
export type MediaJobResult = z.infer<typeof mediaJobResultSchema>;
