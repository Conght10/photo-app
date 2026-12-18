// Lõi `media-process` (docs/28 §3.3, §3.4; BR-58): kiểm tra tệp → giải mã lại pixel → áp hướng EXIF → mã hoá lại WebP 480/1080/1920
// từ pixel (nên KHÔNG metadata nào sống sót) → ghi derived vào portfolio-incoming → xoá bản gốc → báo kết quả.
// Không phụ thuộc Deno/wasm: codec được tiêm vào (index.ts nối wasm thật; test dùng codec giả). Không log đường dẫn/nội dung/PII.
// Import thẳng từng tệp có đuôi `.ts` (Deno không phân giải `export … from './x'` không đuôi trong index.ts).
import {
  DERIVED_WIDTHS,
  MEDIA_LIMITS,
  derivedSize,
  incomingDerivedPath,
  type MediaJobResult,
} from '../../../packages/shared/src/media.ts';
import {
  FORMAT_MIME,
  applyOrientation,
  dHash64,
  encodeBlurhash,
  isAnimatedImage,
  readExifOrientation,
  readImageSize,
  resizeRgba,
  sniffImageFormat,
  webpMetadataChunks,
  type ImageFormat,
  type Rgba,
} from '../../../packages/shared/src/media-pixels.ts';

export type Codec = {
  decode(bytes: Uint8Array, format: ImageFormat): Promise<Rgba>;
  encodeWebp(img: Rgba, quality: number): Promise<Uint8Array>;
};

export type ProcessDeps = {
  fetch: typeof fetch;
  supabaseUrl: string;
  serviceKey: string;
  codec: Codec;
  sha256Hex: (bytes: Uint8Array) => Promise<string>;
};

export type ClaimedJob = {
  id: string;
  ownerId: string;
  kind: 'sample' | 'avatar';
  mime: string | null;
  bytes: number | null;
  sha256: string | null;
  originalPath: string | null;
  attempts: number;
};

const INCOMING = 'portfolio-incoming';
const QUALITIES = [80, 60, 40, 20];
const BATCH = 5;
const MAX_ROUNDS = 10;

const enc = (path: string): string => path.split('/').map(encodeURIComponent).join('/');

function headers(deps: ProcessDeps, extra: Record<string, string> = {}): Record<string, string> {
  return { apikey: deps.serviceKey, Authorization: `Bearer ${deps.serviceKey}`, ...extra };
}

async function rpc<T>(deps: ProcessDeps, fn: string, args: Record<string, unknown>): Promise<T> {
  const res = await deps.fetch(`${deps.supabaseUrl}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: headers(deps, { 'Content-Type': 'application/json' }),
    body: JSON.stringify(args),
  });
  if (!res.ok) throw new Error(`RPC_${fn}_${res.status}`);
  return (await res.json()) as T;
}

async function download(deps: ProcessDeps, path: string): Promise<Uint8Array | null> {
  const res = await deps.fetch(`${deps.supabaseUrl}/storage/v1/object/${INCOMING}/${enc(path)}`, { headers: headers(deps) });
  if (!res.ok) return null;
  return new Uint8Array(await res.arrayBuffer());
}

async function upload(deps: ProcessDeps, path: string, body: Uint8Array): Promise<boolean> {
  const res = await deps.fetch(`${deps.supabaseUrl}/storage/v1/object/${INCOMING}/${enc(path)}`, {
    method: 'POST',
    headers: headers(deps, { 'Content-Type': 'image/webp', 'x-upsert': 'true', 'Cache-Control': 'max-age=31536000' }),
    body,
  });
  return res.ok;
}

async function removeObjects(deps: ProcessDeps, paths: string[]): Promise<boolean> {
  if (paths.length === 0) return true;
  const res = await deps.fetch(`${deps.supabaseUrl}/storage/v1/object/${INCOMING}`, {
    method: 'DELETE',
    headers: headers(deps, { 'Content-Type': 'application/json' }),
    body: JSON.stringify({ prefixes: paths }),
  });
  return res.ok;
}

class JobError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

/** Xử lý một job; trả kết quả theo `mediaJobResultSchema`. Không bao giờ ném (lỗi lạ → PROCESS_FAILED để thử lại). */
export async function processJob(job: ClaimedJob, deps: ProcessDeps): Promise<MediaJobResult> {
  const fail = async (error: string): Promise<MediaJobResult> => {
    // Lỗi kỹ thuật cuối cùng: xoá luôn bản gốc (BR-58); PROCESS_FAILED để nguyên cho lần thử sau.
    let deleted = false;
    if (error !== 'PROCESS_FAILED' && job.originalPath) deleted = await removeObjects(deps, [job.originalPath]).catch(() => false);
    return { id: job.id, ok: false, error, originalDeleted: deleted };
  };
  try {
    if (!job.originalPath || !job.sha256) return await fail('PROCESS_FAILED');
    const original = await download(deps, job.originalPath);
    if (!original) return await fail('PROCESS_FAILED');
    if (original.length > MEDIA_LIMITS.maxBytes) throw new JobError('TOO_LARGE');

    const format = sniffImageFormat(original);
    if (!format) throw new JobError('NOT_IMAGE');
    if (job.mime && job.mime !== FORMAT_MIME[format]) throw new JobError('NOT_IMAGE');
    if ((await deps.sha256Hex(original)) !== job.sha256.toLowerCase()) throw new JobError('HASH_MISMATCH');
    if (isAnimatedImage(original, format)) throw new JobError('ANIMATED');

    // Kích thước từ header TRƯỚC khi giải mã (bảo vệ bộ nhớ Edge Function).
    const size = readImageSize(original, format);
    if (!size) throw new JobError('NOT_IMAGE');
    if (size.width * size.height > MEDIA_LIMITS.maxMegapixels * 1_000_000) throw new JobError('TOO_LARGE');
    if (Math.max(size.width, size.height) > MEDIA_LIMITS.maxLongEdge) throw new JobError('TOO_LARGE');

    const orientation = readExifOrientation(original, format);
    let decoded: Rgba;
    try {
      decoded = await deps.codec.decode(original, format);
    } catch {
      throw new JobError('NOT_IMAGE');
    }
    const upright = applyOrientation(decoded, orientation);
    const min = job.kind === 'avatar' ? MEDIA_LIMITS.minLongEdgeAvatar : MEDIA_LIMITS.minLongEdgeSample;
    if (Math.max(upright.width, upright.height) < min) throw new JobError('TOO_SMALL');

    const phash = dHash64(upright);
    const blurhash = encodeBlurhash(upright);

    for (const w of DERIVED_WIDTHS) {
      const target = derivedSize(upright.width, upright.height, w);
      const scaled = resizeRgba(upright, target.width, target.height);
      let out: Uint8Array | null = null;
      for (const q of QUALITIES) {
        const candidate = await deps.codec.encodeWebp(scaled, q);
        if (candidate.length <= MEDIA_LIMITS.maxPublicFileBytes) {
          out = candidate;
          break;
        }
      }
      if (!out) throw new Error('TOO_BIG_AFTER_ENCODE');
      // Phòng thủ: đầu ra phải là WebP không còn EXIF/XMP/ICC (BR-58).
      if (webpMetadataChunks(out).length > 0) throw new Error('METADATA_LEAK');
      if (!(await upload(deps, incomingDerivedPath(job.ownerId, job.id, w), out))) throw new Error('UPLOAD_FAILED');
    }

    const originalDeleted = await removeObjects(deps, [job.originalPath]).catch(() => false);
    return {
      id: job.id,
      ok: true,
      width: upright.width,
      height: upright.height,
      phash: phash.toString(),
      blurhash,
      originalDeleted,
    };
  } catch (e) {
    if (e instanceof JobError) return await fail(e.code);
    return await fail('PROCESS_FAILED');
  }
}

export type DispatchResult = { claimed: number; ok: number; failed: number };

/** Lấy lô job → xử lý tuần tự (nặng CPU) → báo kết quả; lặp tới khi hết việc hoặc hết vòng. Chỉ trả số lượng. */
export async function runMediaProcess(deps: ProcessDeps): Promise<DispatchResult> {
  const total: DispatchResult = { claimed: 0, ok: 0, failed: 0 };
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const jobs = await rpc<ClaimedJob[]>(deps, 'system_claim_media_jobs', { p_limit: BATCH });
    if (jobs.length === 0) break;
    const results: MediaJobResult[] = [];
    for (const job of jobs) {
      const r = await processJob(job, deps);
      results.push(r);
      if (r.ok) total.ok++;
      else total.failed++;
    }
    total.claimed += jobs.length;
    await rpc<number>(deps, 'system_complete_media_job', { p_results: results });
  }
  return total;
}
