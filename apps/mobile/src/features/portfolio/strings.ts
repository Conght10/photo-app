/** Chuỗi M12 "Ảnh mẫu" (UC-T03). Chỉ nói điều server đã xác nhận: chưa duyệt thì không nói "đã duyệt". */
const REJECT_REASONS: Record<string, string> = {
  P01: 'Nội dung không phù hợp để hiện công khai.',
  P02: 'Ảnh có nội dung bạo lực.',
  P03: 'Ảnh chưa xác nhận là của bạn.',
  P04: 'Ảnh có chữ, số liên hệ hoặc quảng cáo đè lên.',
  P05: 'Ảnh mờ hoặc chất lượng chưa đủ.',
  P06: 'Ảnh có trẻ em chưa đủ điều kiện hiển thị.',
  P07: 'Nội dung không phù hợp quy định.',
  P08: 'Ảnh có khiếu nại về quyền hình ảnh.',
  P09: 'Ảnh không được duyệt.',
  NOT_IMAGE: 'Chưa xử lý được ảnh này. Thử tải lại hoặc chọn ảnh khác.',
  TOO_LARGE: 'Ảnh nặng quá. Chọn ảnh khác hoặc xuất lại nhỏ hơn.',
  TOO_SMALL: 'Ảnh hơi nhỏ, khách xem sẽ bị mờ. Chọn ảnh gốc to hơn.',
  ANIMATED: 'Chưa xử lý được ảnh này. Thử tải lại hoặc chọn ảnh khác.',
  HASH_MISMATCH: 'Chưa xử lý được ảnh này. Thử tải lại hoặc chọn ảnh khác.',
  PROCESS_FAILED: 'Chưa xử lý được ảnh này. Thử tải lại hoặc chọn ảnh khác.',
};

export const portfolioStrings = {
  eyebrow: 'Hồ sơ',
  title: 'Ảnh mẫu',
  subtitle: 'Khách chỉ thấy ảnh đã được duyệt. Ảnh mới cần được xem trước khi hiện.',
  loadError: 'Chưa tải được ảnh mẫu. Kéo xuống để thử lại.',
  retry: 'Thử lại',
  coverLabel: 'Ảnh bìa hiện tại',
  noCover: 'Chưa có ảnh bìa',
  empty: 'Chưa có ảnh mẫu. Thêm ảnh để khách thấy phong cách của bạn.',
  filterStatusLabel: 'Lọc theo trạng thái',
  filterCategoryLabel: 'Lọc theo thể loại',
  statusFilters: {
    all: 'Tất cả',
    pending: 'Đang chờ duyệt',
    rejected: 'Bị từ chối',
    hidden: 'Đang ẩn',
  },
  allCategories: 'Mọi thể loại',
  reason: {
    uploading: 'Đang tải lên',
    processing: 'Đang xử lý ảnh',
  },
  rejectReason: (code: string | null) =>
    (code ? REJECT_REASONS[code] : undefined) ?? 'Ảnh không được duyệt.',
  // Banner khi cờ tải ảnh chưa mở (server PHOTO_UPLOAD_ENABLED tắt): bình tĩnh, không phải lỗi của thợ.
  uploadDisabledTitle: 'Tính năng tải ảnh chưa mở',
  uploadDisabledBody: 'Hiện chưa thêm được ảnh mẫu. Các phần khác của hồ sơ vẫn sửa bình thường.',

  // Sheet "Thêm ảnh"
  addTitle: 'Thêm ảnh mẫu',
  addCategoryLabel: 'Thể loại (tuỳ chọn, áp cho cả đợt)',
  addNoCategory: 'Chưa chọn',
  hasPeople: 'Ảnh có người',
  hasPeopleHint: 'Bật nếu có người nhìn thấy được trong ảnh.',
  consent:
    'Tôi xác nhận đã được người trong ảnh đồng ý (ảnh trẻ em: của cha mẹ hoặc người giám hộ).',
  pick: 'Chọn ảnh từ thư viện',
  cancel: 'Đóng',

  // Tiến độ đợt tải
  batchPreparing: 'Đang chuẩn bị ảnh…',
  batchProgress: (done: number, total: number) => `Đang tải ${done}/${total} ảnh`,
  batchDone: (ok: number, failed: number) =>
    failed === 0
      ? `Đã gửi ${ok} ảnh. Ảnh sẽ hiện sau khi được duyệt.`
      : `Đã gửi ${ok} ảnh, ${failed} ảnh chưa tải được.`,
  retryUpload: 'Tải lại',
  discardUpload: 'Bỏ ảnh này',
  failedReasonPrefix: 'Chưa tải được',

  // Sheet chi tiết
  detailTitle: 'Chi tiết ảnh',
  category: 'Thể loại',
  noCategory: 'Không chọn',
  visible: 'Hiện cho khách',
  visibleHint: 'Tắt để ẩn ảnh khỏi trang của bạn. Ảnh ẩn không tính vào số ảnh mẫu.',
  visibleOnlyApproved: 'Chỉ ảnh đã được duyệt mới bật/tắt hiển thị.',
  setCover: 'Đặt làm ảnh bìa',
  isCover: 'Đang là ảnh bìa',
  coverNeedsApproved: 'Ảnh này chưa được duyệt nên chưa làm bìa được.',
  delete: 'Xoá ảnh',
  saved: 'Đã lưu',
  appeal: 'Khiếu nại',
  appealBody: 'Lý do khiếu nại',
  appealHint: 'Tối đa 500 ký tự. Mỗi ảnh khiếu nại được một lần, trong 14 ngày.',
  appealSend: 'Gửi khiếu nại',
  appealSent: 'Đã gửi khiếu nại. Chúng tôi sẽ báo kết quả khi xem xong.',
  appealAlready: 'Ảnh này đã được khiếu nại.',
  technicalFail: 'Lỗi xử lý ảnh, không khiếu nại được. Hãy thử tải lại ảnh.',

  // Xác nhận
  deleteTitle: 'Xoá ảnh này?',
  deleteBody: 'Không hoàn lại được.',
  deleteCoverBody:
    'Ảnh này đang là ảnh bìa. Xoá thì trang bạn tạm không có ảnh bìa và có thể bị ẩn khỏi Khám phá.',
  deleteYes: 'Xoá ảnh',
  deleteKeep: 'Giữ lại',
  hideCoverTitle: 'Ẩn ảnh bìa?',
  hideCoverBody: 'Ảnh này đang là ảnh bìa. Ẩn thì trang bạn tạm không có ảnh bìa.',
  hideYes: 'Ẩn ảnh',
  moveFailed: 'Chưa đổi được thứ tự. Thử lại nhé.',
} as const;
