import { ownerStartVerificationSchema, ownerVerificationSchema, type Json } from '@shotbook/shared';
import type { PickedAsset } from '@/features/portfolio/prepare-photo';
import type { Db } from '@/lib/supabase';
import { callRpc, dropValue, failure, type MediaResult } from './media-result';
import type { PreparedPhoto } from './portfolio-types';
import type { Verification, VerificationRepository, VerificationStatus } from './verification-types';

const BUCKET = 'verification-private';
const NAME = { doc_front: 'front', selfie: 'selfie' } as const;

const statusOf = (s: string | undefined): VerificationStatus =>
  s === undefined ? 'not_started' : s === 'cancelled' ? 'expired' : (s as VerificationStatus);

export type VerificationSupabaseOptions = {
  /** Mã hoá lại ảnh (xoay + JPEG, bỏ EXIF/GPS) trước khi tải: mặc định `preparePhoto` (cần Expo); test truyền bản giả. */
  prepare?: (asset: PickedAsset) => Promise<PreparedPhoto>;
};

/**
 * Xác minh danh tính (G): RPC `owner_*_verification`; ảnh giấy tờ/selfie đi thẳng lên bucket riêng
 * `verification-private` theo đường dẫn mà policy `storage_can_upload_verification` đòi
 * (`<uid>/<verificationId>/(front|selfie).jpg`). Không có quyền đọc lại — vận hành ký URL ngắn hạn.
 */
export function createSupabaseVerificationRepository(
  db: Db,
  opts: VerificationSupabaseOptions = {},
): VerificationRepository {
  const prepare =
    opts.prepare ??
    (async (a: PickedAsset) => (await import('@/features/portfolio/prepare-photo')).preparePhoto(a));
  const uid = async (): Promise<string | null> => (await db.auth.getSession()).data.session?.user.id ?? null;

  async function get(): Promise<MediaResult<Verification>> {
    const r = await callRpc(db, 'owner_get_verification', {});
    if (!r.ok) return r;
    const p = ownerVerificationSchema.safeParse(r.value);
    if (!p.success) return failure('NETWORK');
    const v = p.data;
    const owner = v.verificationId ? await uid() : null;
    const file = (k: 'front' | 'selfie', up: boolean | undefined) =>
      up && owner && v.verificationId ? `${owner}/${v.verificationId}/${k}.jpg` : null;
    return {
      ok: true,
      value: {
        id: v.verificationId ?? null,
        status: statusOf(v.status),
        rejectCode: v.rejectCode ?? null,
        declaredName: '',
        docFrontPath: file('front', v.filesUploaded?.front),
        selfiePath: file('selfie', v.filesUploaded?.selfie),
        verificationCode: v.verificationCode ?? null,
        codeExpiresAt: v.codeExpiresAt ?? null,
        transferClaimed: v.transferClaimed ?? false,
      },
    };
  }

  return {
    get,

    async start() {
      const r = await callRpc(db, 'owner_start_verification', { p_method: 'manual_id' });
      if (!r.ok) return r;
      return ownerStartVerificationSchema.safeParse(r.value).success ? get() : failure('NETWORK');
    },

    async uploadDocument(id, kind, asset) {
      const owner = await uid();
      if (!owner) return failure('FORBIDDEN');
      let photo: PreparedPhoto;
      try {
        photo = await prepare(asset);
      } catch {
        return failure('VALIDATION', 'IMAGE_UNREADABLE');
      }
      if (photo.byteLength > 5 * 1024 * 1024) return failure('VALIDATION', 'FILE_TOO_LARGE');
      const path = `${owner}/${id}/${NAME[kind]}.jpg`;
      try {
        // Chỉ insert (không upsert): chọn lại ảnh sau khi đã lên → 409; xoá hồ sơ rồi làm lại để đổi ảnh.
        const { error } = await db.storage.from(BUCKET).upload(path, photo.data, {
          contentType: 'image/jpeg',
          upsert: false,
        });
        if (error) {
          const dup = /exists|duplicate|409/i.test(`${error.message} ${(error as { statusCode?: string }).statusCode ?? ''}`);
          return dup ? failure('ALREADY_EXISTS') : failure('NETWORK');
        }
        return { ok: true, value: { path } };
      } catch {
        return failure('NETWORK');
      }
    },

    submit: async (id, declaredName) =>
      dropValue(
        await callRpc(db, 'owner_submit_verification', {
          p_verification_id: id,
          p_declared_name: declaredName.trim() ? declaredName.trim() : null,
        } satisfies Record<string, Json>),
      ),
    cancel: async (id) => dropValue(await callRpc(db, 'owner_cancel_verification', { p_verification_id: id })),
    markTransfer: async (id) =>
      dropValue(await callRpc(db, 'owner_mark_verification_transfer', { p_verification_id: id })),
  };
}
