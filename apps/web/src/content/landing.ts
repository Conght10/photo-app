/** Trang giới thiệu cho thợ chụp ảnh. Chỉ nói điều app đang làm (CLAUDE.md: không bịa số liệu, không hứa tính năng chưa có). */
export const landingContent = {
  brand: 'Shotbook',
  eyebrow: 'Dành cho nhiếp ảnh gia tự do',
  title: 'Khách tự đặt lịch, bạn yên tâm cầm máy',
  subtitle:
    'Gửi một đường dẫn cá nhân. Khách chọn giờ trống và giữ chỗ bằng cọc VietQR chuyển thẳng vào tài khoản của bạn.',
  cta: {
    install: 'Tải app trên Google Play',
    soon: 'Sắp có trên Google Play',
    soonHint: 'Chúng tôi sẽ thêm link tải khi app lên cửa hàng.',
  },
  stepsHeading: 'Cách hoạt động',
  steps: [
    {
      title: 'Một link đặt lịch của riêng bạn',
      body: 'Tạo hồ sơ, gói chụp và giờ rảnh trong app, rồi gửi link cho khách qua Zalo hay tin nhắn.',
    },
    {
      title: 'Khách chọn giờ trống',
      body: 'Khách thấy các giờ còn trống, chọn gói và để lại thông tin. Hai khách không giữ được cùng một giờ.',
    },
    {
      title: 'Giữ chỗ bằng cọc VietQR',
      body: 'Khách quét mã VietQR và chuyển cọc thẳng vào tài khoản của bạn. Shotbook không giữ tiền.',
    },
    {
      title: 'Bạn xác nhận bằng tay',
      body: 'Khi thấy tiền về, bạn bấm xác nhận trong app. Chỉ khi đó lịch mới được xác nhận với khách.',
    },
  ],
  honestHeading: 'Nói rõ trước',
  honest: [
    'Shotbook không giữ tiền cọc và không thu phần trăm trên khoản cọc.',
    'Việc xác nhận đã nhận cọc luôn do bạn quyết định, không tự động.',
    'Chính sách huỷ và hoàn cọc do bạn tự đặt và thoả thuận với khách.',
  ],
  footer: {
    terms: 'Điều khoản',
    privacy: 'Chính sách quyền riêng tư',
    deleteAccount: 'Xoá tài khoản',
    note: 'Shotbook là tên làm việc.',
  },
  meta: {
    title: 'Shotbook — nhận đặt lịch chụp ảnh qua một link',
    description:
      'Link đặt lịch cá nhân cho nhiếp ảnh gia: khách chọn giờ trống, giữ chỗ bằng cọc VietQR chuyển thẳng cho bạn, bạn xác nhận bằng tay.',
  },
} as const;
