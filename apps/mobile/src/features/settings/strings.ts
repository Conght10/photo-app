export const settingsStrings = {
  signOut: 'Đăng xuất',
  groupBookingPage: 'Trang đặt lịch',
  groupMoney: 'Nhận tiền',
  groupApp: 'Ứng dụng',
  profile: 'Hồ sơ & link',
  packages: 'Gói chụp',
  availability: 'Giờ rảnh & ngày nghỉ',
  bookingRules: 'Đặt lịch',
  bookingRulesValue: 'Giữ chỗ 24 giờ · báo trước 12 giờ',
  deposit: 'Nhận cọc',
  depositValue: (bank: string, last4: string) => `${bank} ••••${last4}`,
  depositMissing: 'Chưa có — khách chưa thể cọc',
  notifications: 'Thông báo',
  notificationsOff: 'Đang tắt — bật để không lỡ lịch mới',
  notificationsOn: 'Đang bật',
  /** Kết quả khi bấm "Thông báo" (data/push-device.ts) */
  push: {
    enabled:
      'Đã bật thông báo trên máy này. Bạn sẽ được báo khi có lịch mới hoặc khách báo đã chuyển cọc.',
    denied: 'Bạn chưa cho phép thông báo. Bấm lại khi muốn bật.',
    blocked:
      'Thông báo đang bị tắt cho Shotbook. Bật lại trong Cài đặt của điện thoại rồi quay lại đây.',
    unsupported:
      'Thông báo chỉ hoạt động trên điện thoại thật, không chạy trên trình duyệt hay máy ảo.',
    unconfigured: 'Bản cài này chưa được cấu hình thông báo đẩy.',
    error: 'Chưa bật được thông báo. Kiểm tra kết nối rồi thử lại.',
  },
  plan: 'Gói dịch vụ',
  planValue: (plan: 'free' | 'pro') => (plan === 'pro' ? 'Pro' : 'Miễn phí'),
  security: 'Bảo mật',
  securityValue: 'Đăng xuất mọi thiết bị · lịch sử thay đổi',
  legal: 'Hỗ trợ & pháp lý',
  share: 'Chia sẻ link đặt lịch',
  deleteAccount: 'Xoá tài khoản',
  deleteTitle: 'Xoá tài khoản?',
  deleteBody:
    'Bạn sẽ phải xác thực lại. Trang đặt lịch ngừng nhận khách ngay; dữ liệu được xoá theo chính sách lưu trữ.',
  deleteConfirm: 'Tiếp tục xoá',
  notWiredYet: 'Mục này sẽ hoạt động khi nối máy chủ.',
} as const;
