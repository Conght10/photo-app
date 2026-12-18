/**
 * Cấu hình trang tĩnh (landing, điều khoản, quyền riêng tư, xoá tài khoản). Chủ repo điền các
 * giá trị còn trống trước khi ra mắt; trống = giao diện hiển thị trạng thái "sắp có"/"đang cập nhật".
 */
export const siteConfig = {
  /** Link cài app trên Google Play. Trống = hiện "Sắp có trên Google Play". */
  playStoreUrl: '',
  /** Email hỗ trợ/liên hệ (xoá tài khoản, quyền dữ liệu). Trống = hiện chỗ giữ chỗ. */
  contactEmail: '',
  /** Tên chủ thể vận hành (cá nhân/công ty). Trống = hiện chỗ giữ chỗ. */
  operatorName: '',
  /** Hiện banner "Bản nháp — đang chờ rà soát pháp lý" trên Điều khoản và Chính sách. Tắt khi đã rà soát. */
  legalDraft: true,
} as const;

/** Phiên bản + ngày hiệu lực của Điều khoản và Chính sách (một nguồn duy nhất). */
export const legalVersion = {
  version: '2026-12-draft-1',
  /** YYYY-MM-DD */
  effectiveDate: '2026-12-18',
} as const;

export const PLACEHOLDER = {
  operator: '[Tên chủ thể]',
  email: '[Email liên hệ]',
} as const;

export function contactEmail(): string {
  return siteConfig.contactEmail || PLACEHOLDER.email;
}
export function operatorName(): string {
  return siteConfig.operatorName || PLACEHOLDER.operator;
}

/** Thay `{{operator}}`/`{{email}}` trong nội dung bằng giá trị cấu hình (hoặc chỗ giữ chỗ nếu trống). */
export function fillPlaceholders(text: string): string {
  return text.replaceAll('{{operator}}', operatorName()).replaceAll('{{email}}', contactEmail());
}
