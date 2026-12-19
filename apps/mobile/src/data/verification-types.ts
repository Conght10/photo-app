import type { MediaResult } from './media-result';
import type { PickedAsset } from '@/features/portfolio/prepare-photo';

/** Trạng thái hồ sơ xác minh (docs/28 §2.12); `not_started` = chưa có hồ sơ nào. Server `cancelled` được gộp vào `expired`. */
export type VerificationStatus = 'not_started' | 'draft' | 'pending' | 'approved' | 'rejected' | 'needs_recheck' | 'revoked' | 'expired';
export type Verification = {
  id: string | null;
  status: VerificationStatus;
  rejectCode: string | null;
  /** Server không trả lại tên đã khai: chỉ có ở bản mock. */
  declaredName: string;
  /** Đường dẫn trong bucket `verification-private` khi tệp đã lên; null nếu chưa. */
  docFrontPath: string | null;
  selfiePath: string | null;
  verificationCode: string | null;
  codeExpiresAt: string | null;
  /** Thợ đã báo "tôi đã chuyển" (chỉ khi hồ sơ đang mở). */
  transferClaimed: boolean;
};
export type VerificationKind = 'doc_front' | 'selfie';
export interface VerificationRepository {
  get(): Promise<MediaResult<Verification>>;
  start(): Promise<MediaResult<Verification>>;
  /** Re-encode JPEG (bỏ EXIF) rồi tải lên `verification-private/<uid>/<id>/(front|selfie).jpg`. */
  uploadDocument(id: string, kind: VerificationKind, asset: PickedAsset): Promise<MediaResult<{ path: string }>>;
  submit(id: string, declaredName: string): Promise<MediaResult>;
  cancel(id: string): Promise<MediaResult>;
  markTransfer(id: string): Promise<MediaResult>;
}
