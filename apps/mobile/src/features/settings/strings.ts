export const settingsStrings = {
  signOut: 'Đăng xuất',
  groupBookingPage: 'Trang đặt lịch',
  groupMoney: 'Tiền cọc',
  groupApp: 'Ứng dụng',
  profile: 'Hồ sơ và link',
  packages: 'Gói chụp',
  availability: 'Giờ rảnh và ngày nghỉ',
  bookingRules: 'Quy tắc đặt lịch',
  discovery: 'Hiện trên Khám phá',
  trustedDirect: 'Cho khách tin cậy đặt thẳng',
  trustedDirectHint: 'Khách từng đặt và đã chụp xong có thể đặt không cần bạn duyệt.',
  bookingRulesValue: (holdHours: string) => `Giữ chỗ ${holdHours} · báo trước 12 giờ`,
  deposit: 'Tài khoản nhận cọc',
  depositValue: (bank: string, last4: string) => `${bank} ••••${last4}`,
  depositMissing: 'Chưa có — khách chưa thể cọc',
  notifications: 'Thông báo',
  notificationsOff: 'Đang tắt · bật để nhận tin lịch mới',
  notificationsOn: 'Đang bật',
  notifyTomorrow: 'Nhắc lịch ngày mai',
  notifyTomorrowValue: 'Báo lúc 18:00 hôm trước',
  notifyPrefError: 'Chưa lưu được lựa chọn. Kiểm tra kết nối rồi thử lại.',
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
  security: 'Bảo mật',
  securityValue: 'Đăng xuất khỏi mọi máy · lịch sử thay đổi',
  legal: 'Hỗ trợ và điều khoản',
  share: 'Chia sẻ link đặt lịch',
} as const;
