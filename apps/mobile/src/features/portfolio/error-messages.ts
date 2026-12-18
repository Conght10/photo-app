import type { MediaFailure } from '@/data/media-result';

/** Câu thông báo cho lỗi RPC ảnh/hồ sơ công khai (UC-T02/T03 bảng ngoại lệ). Tách riêng để test không cần React. */
export const mediaErrorStrings = {
  featureDisabled: 'Tính năng tải ảnh chưa mở. Chúng tôi sẽ báo khi bạn có thể thêm ảnh.',
  fileType: 'Ảnh này không dùng được. Chọn ảnh JPEG, PNG hoặc WebP nhé.',
  fileTooLarge: 'Ảnh nặng quá. Chọn ảnh khác hoặc xuất lại nhỏ hơn.',
  imageTooSmall: 'Ảnh hơi nhỏ, khách xem sẽ bị mờ. Chọn ảnh gốc to hơn.',
  contentRejected: 'Nội dung có từ không được phép. Sửa lại rồi lưu nhé.',
  consentRequired: 'Ảnh có người cần bạn xác nhận đã được họ đồng ý.',
  notApproved: 'Ảnh này chưa được duyệt nên chưa làm bìa được.',
  maxSamples: 'Bạn đã đủ 60 ảnh mẫu. Xoá bớt ảnh để thêm ảnh mới.',
  dailyUploads: 'Hôm nay bạn đã tải nhiều ảnh rồi. Thử lại vào ngày mai.',
  maxPendingAvatars: 'Bạn đang có 3 ảnh đại diện chờ duyệt. Chờ kết quả rồi thử lại.',
  maxCategories: 'Chọn tối đa 4 thể loại.',
  maxRegions: 'Chọn tối đa 5 khu vực.',
  alreadyExists: 'Bạn đã tải ảnh này rồi.',
  windowClosed: 'Đã quá 14 ngày, không khiếu nại được nữa.',
  invalidTransition: 'Ảnh đang ở trạng thái khác. Kéo xuống để làm mới rồi thử lại.',
  notFound: 'Không tìm thấy mục này. Kéo xuống để làm mới.',
  inactiveItem: 'Mục này không còn trong danh sách. Chọn mục khác.',
  validation: 'Thông tin chưa hợp lệ. Kiểm tra lại rồi thử nhé.',
  network: 'Mất mạng, chưa lưu được. Có mạng lại, thử lại nhé.',
  rateLimited: 'Bạn thao tác hơi nhanh. Chờ một lát rồi thử lại.',
  generic: 'Có lỗi xảy ra. Thử lại sau nhé.',
} as const;

const m = mediaErrorStrings;

export function describeMediaError(f: MediaFailure): string {
  switch (f.error) {
    case 'FORBIDDEN':
      return f.detail === 'FEATURE_DISABLED' ? m.featureDisabled : m.generic;
    case 'VALIDATION':
      switch (f.detail) {
        case 'FILE_TYPE':
          return m.fileType;
        case 'FILE_TOO_LARGE':
          return m.fileTooLarge;
        case 'IMAGE_TOO_SMALL':
          return m.imageTooSmall;
        case 'CONTENT_REJECTED':
          return m.contentRejected;
        case 'REGION_INACTIVE':
        case 'CATEGORY_INACTIVE':
        case 'STYLE_INACTIVE':
          return m.inactiveItem;
        default:
          return m.validation;
      }
    case 'NOT_ELIGIBLE':
      return f.codes?.includes('CONSENT_REQUIRED') ? m.consentRequired : m.notApproved;
    case 'LIMIT_REACHED':
      switch (f.detail) {
        case 'MAX_SAMPLES':
          return m.maxSamples;
        case 'DAILY_UPLOADS':
          return m.dailyUploads;
        case 'MAX_PENDING_AVATARS':
          return m.maxPendingAvatars;
        default:
          return m.generic;
      }
    case 'ALREADY_EXISTS':
      return m.alreadyExists;
    case 'WINDOW_CLOSED':
      return m.windowClosed;
    case 'INVALID_TRANSITION':
      return m.invalidTransition;
    case 'NOT_FOUND':
      return m.notFound;
    case 'RATE_LIMITED':
      return m.rateLimited;
    case 'NETWORK':
      return m.network;
    default:
      return m.generic;
  }
}

/** Cờ PHOTO_UPLOAD_ENABLED tắt: app chỉ biết qua lỗi này (không đọc được feature_flags). */
export const isFeatureDisabled = (f: MediaFailure): boolean =>
  f.error === 'FORBIDDEN' && f.detail === 'FEATURE_DISABLED';

/** Lỗi do số lượng hồ sơ công khai: LIMIT_REACHED không detail → chọn câu theo ngữ cảnh gọi. */
export function describeProfileLimit(
  f: MediaFailure,
  what: 'categories' | 'regions',
): string | null {
  return f.error === 'LIMIT_REACHED' && !f.detail
    ? what === 'categories'
      ? m.maxCategories
      : m.maxRegions
    : null;
}
