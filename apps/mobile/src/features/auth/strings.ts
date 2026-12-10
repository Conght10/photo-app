export const authStrings = {
  appName: 'Shotbook',
  tagline: 'Lịch chụp & cọc VietQR cho thợ ảnh',
  /**
   * M1 — trang giới thiệu & đăng ký. Chỉ nói điều app làm được thật (docs/00, BF-01..04);
   * không số liệu, đánh giá hay giá bán chưa chốt (CLAUDE.md §3).
   */
  signIn: 'Đăng nhập',
  eyebrow: 'App cho thợ chụp ảnh tự do',
  heroTitle: 'Quản lý lịch chụp và tiền cọc gọn ngay trên điện thoại',
  heroBody:
    'Tạo gói chụp, mở giờ trống và nhận cọc VietQR qua một link duy nhất. Bớt nhắn tin, không lo trùng lịch.',
  preview: {
    a11y: 'Minh hoạ màn Hôm nay trong app: buổi chụp trong ngày, khách báo đã chuyển cọc VietQR và nút chia sẻ link đặt lịch.',
    caption: 'Minh hoạ màn Hôm nay',
    today: 'Hôm nay',
    date: 'Thứ năm, 18/12',
    claimed: 'Khách báo đã chuyển cọc',
    amount: '450.000 ₫ · VietQR',
    confirm: 'Xác nhận',
    sessions: [
      { time: '09:00', title: 'Chân dung ngoài trời', client: 'Lan Anh', status: 'Đã cọc' },
      { time: '15:00', title: 'Ảnh gia đình', client: 'Minh Quân', status: 'Chờ cọc' },
    ],
    link: 'shotbook.app/ten-cua-ban',
    share: 'Chia sẻ link',
  },
  benefitsTitle: 'Vì sao dùng Shotbook',
  benefits: [
    {
      key: 'fast',
      title: 'Nhận khách nhanh hơn',
      body: 'Gửi một link thay cho chục tin nhắn hỏi ngày giờ. Khách không cần cài app.',
    },
    {
      key: 'money',
      title: 'Rõ ràng tiền cọc',
      body: 'Mã VietQR đúng số tiền, nội dung riêng cho từng lịch. Tiền vào thẳng tài khoản của bạn — Shotbook không giữ tiền.',
    },
    {
      key: 'calendar',
      title: 'Không trùng lịch',
      body: 'Khách chỉ chọn được giờ còn trống. Lịch bạn tự thêm cũng được kiểm tra trùng.',
    },
  ],
  howTitle: 'Cách hoạt động',
  steps: [
    { title: 'Tạo gói & giờ trống', body: 'Tên, giá, thời lượng và giờ bạn nhận chụp.' },
    { title: 'Gửi link qua Zalo, Instagram, Facebook', body: 'Khách tự chọn giờ và chuyển cọc.' },
    {
      title: 'Theo dõi lịch & cọc trên app',
      body: 'Thấy tiền vào thì bấm xác nhận — khách được báo ngay.',
    },
  ],
  /** Chưa chốt giá (docs/00): không ghi "miễn phí" cho tới khi có quyết định. */
  signUpCta: 'Dùng thử ngay',
  trustLine: 'Dành cho nhiếp ảnh gia & studio nhỏ · Thiết lập 3 bước trên điện thoại',
  haveAccount: 'Đã có tài khoản?',
  noAccount: 'Chưa có tài khoản?',
  createAccount: 'Tạo tài khoản',
  back: 'Quay lại',
  signUpTitle: 'Tạo tài khoản',
  signUpBody:
    'Nhập email để nhận mã xác nhận 6 số. Sau đó bạn thiết lập trang đặt lịch trong 3 bước.',
  signInTitle: 'Đăng nhập',
  signInBody: 'Nhập email bạn đã đăng ký. Shotbook gửi mã 6 số, không cần mật khẩu.',
  emailPlaceholder: 'ban@example.com',
  codeTitle: 'Nhập mã 6 số',
  email: 'Email',
  emailInvalid: 'Email chưa đúng định dạng.',
  sendCode: 'Gửi mã',
  codeSentTo: (email: string) => `Mã 6 số đã gửi tới ${email}. Mã có hiệu lực 10 phút.`,
  code: 'Mã xác thực',
  codeInvalid: 'Mã gồm 6 chữ số.',
  /** Thông điệp trung tính — không tiết lộ email có tồn tại hay không (M1). */
  codeRejected: 'Mã không đúng hoặc đã hết hạn. Thử lại hoặc gửi mã mới.',
  verify: 'Xác nhận',
  resend: 'Gửi lại mã',
  resendIn: (time: string) => `Gửi lại mã sau ${time}`,
  checkSpam: 'Không thấy email? Kiểm tra mục Spam/Quảng cáo.',
  changeEmail: 'Đổi email',
  reauthTitle: 'Xác thực lại',
  reauthBody:
    'Để bảo vệ tiền cọc, bạn cần nhập mã gửi tới email trước khi đổi thông tin quan trọng.',
} as const;
