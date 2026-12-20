export const commonStrings = {
  loading: 'Đang tải…',
  errorTitle: 'Chưa tải được dữ liệu',
  errorBody: 'Kiểm tra kết nối rồi thử lại nhé.',
  retry: 'Thử lại',
  back: 'Quay lại',
  close: 'Đóng',
  cancel: 'Huỷ',
  save: 'Lưu',
  next: 'Tiếp tục',
  copied: 'Đã sao chép',
  tabs: { today: 'Hôm nay', calendar: 'Lịch', clients: 'Khách', settings: 'Hồ sơ' },
  days: { today: 'Hôm nay', tomorrow: 'Ngày mai', yesterday: 'Hôm qua' },
  /** Nhãn ngày mờ trên dải ngày: thợ nghỉ vs. đã kín giờ. */
  dayOff: 'Nghỉ',
  dayFull: 'Kín',
  /** Toast (docs/20 §2.16): thông báo ngắn tự tắt ~3 giây. */
  toast: {
    undo: 'Hoàn tác',
    dismissA11y: 'Đóng thông báo',
    linkCopied: 'Đã sao chép link',
    saved: 'Đã lưu',
  },
  /** Trạng thái trống dùng chung (màn có câu riêng thì dùng câu riêng). */
  empty: {
    title: 'Chưa có gì ở đây',
    search: 'Không tìm thấy kết quả phù hợp.',
  },
  /** Lưới giờ: nhóm theo buổi. */
  timeGroups: { morning: 'Sáng', afternoon: 'Chiều', evening: 'Tối' },
  moneySuffix: '₫',
  /** Thẻ "Khách sẽ thấy" (docs/20 §2.40). */
  livePreviewLabel: 'KHÁCH SẼ THẤY',
  /** Trạng thái nội dung (docs/20 §2.42) — bảng riêng, tách bảng trạng thái lịch. */
  contentStatus: {
    pending: 'Đang chờ duyệt',
    approved: 'Đã duyệt',
    rejected: 'Bị từ chối',
    hidden: 'Đang ẩn',
    verified: 'Đã xác minh',
    resubmit: 'Cần nộp lại',
    not_started: 'Chưa xác minh',
    draft: 'Đang làm',
    expired: 'Hồ sơ hết hạn',
    a11y: (label: string, reason?: string) => `Trạng thái nội dung: ${label}${reason ? `. ${reason}` : ''}`,
  },
  /** Hàng điều kiện (docs/20 §2.45). */
  checklist: { done: 'Đã đạt', todo: 'Chưa đạt' },
  sheetHandleA11y: 'Kéo xuống để đóng',
  newBookingA11y: 'Tạo lịch thủ công',
  screens: {
    login: 'Đăng nhập',
    setup: 'Thiết lập',
    booking: 'Chi tiết lịch',
    newBooking: 'Tạo lịch',
    client: 'Khách',
    bankAccount: 'Nhận cọc',
    share: 'Chia sẻ link',
  },
  /** Tên kênh thông báo Android (hiện trong Cài đặt hệ thống). */
  pushChannel: 'Lịch & tiền cọc',
  /** Lỗi khi ghi (RPC owner_*): nói điều gì xảy ra + làm gì tiếp (docs/19 §4). */
  repoErrors: {
    NETWORK: 'Chưa lưu được. Kiểm tra kết nối rồi thử lại.',
    INVALID_TRANSITION: 'Lịch này vừa đổi trạng thái ở nơi khác. Đã tải lại, kiểm tra rồi thử lại.',
    SLOT_TAKEN: 'Giờ này vừa có lịch khác. Chọn giờ khác nhé.',
    VALIDATION: 'Thông tin chưa hợp lệ. Kiểm tra lại rồi lưu.',
    NOT_FOUND: 'Không tìm thấy dữ liệu này nữa. Đã tải lại.',
    SLUG_UNAVAILABLE: 'Link này đã có người dùng. Thử link khác.',
    SLUG_COOLDOWN: 'Link đặt lịch chỉ đổi được 30 ngày một lần. Bạn thử lại sau nhé.',
    PHONE_TAKEN: 'Số điện thoại này đang là của một khách khác trong danh sách của bạn.',
    PHONE_OF_DELETED_CLIENT:
      'Số điện thoại này thuộc một khách bạn đã xoá trước đó. Dùng số khác, hoặc tạo lịch mới với số này để khôi phục khách đó.',
    CLIENT_HAS_ACTIVE_BOOKING:
      'Khách này còn lịch chưa kết thúc. Hoàn thành hoặc huỷ các lịch đó trước khi xoá.',
    REAUTH_REQUIRED: 'Nhập mã gửi qua email để xác nhận đây là bạn.',
    FORBIDDEN: 'Tài khoản của bạn đang bị giới hạn nên chưa làm được việc này.',
  },
} as const;
