export const authStrings = {
  appName: 'Shotbook',
  /**
   * M1 — trang giới thiệu & đăng ký. Chỉ nói điều app làm được thật (docs/00, BF-01..04);
   * không số liệu, đánh giá hay giá bán chưa chốt (CLAUDE.md §3).
   */
  signIn: 'Đăng nhập',
  /** M1 → chế độ khách (chỉ khi bật cờ khách). */
  findPhotographerLink: 'Bạn đang tìm thợ chụp ảnh?',
  /** Dưới ô email (M1 khi bật cờ khách, và K4). */
  sharedAccountNote:
    'Một tài khoản dùng được cho cả khách và thợ. Đổi chế độ trong Tài khoản / Hồ sơ.',
  eyebrow: 'Dành cho nhiếp ảnh gia tự do',
  heroTitle: 'Khách tự đặt lịch, bạn yên tâm cầm máy',
  heroBody: 'Gửi một link, khách tự chọn giờ và giữ chỗ bằng VietQR.',
  preview: {
    a11y: 'Minh hoạ màn Hôm nay trong app: buổi chụp trong ngày, khách báo đã chuyển cọc và nút chia sẻ link đặt lịch.',
    today: 'Hôm nay',
    date: 'Thứ năm 18/12',
    claimed: 'Chờ bạn xác nhận cọc',
    amount: '450.000 ₫ · cọc',
    confirm: 'Xác nhận cọc',
    sessions: [
      { time: '09:00', title: 'Chân dung ngoài trời', client: 'Lan Anh', status: 'Đã xác nhận' },
      { time: '15:00', title: 'Ảnh gia đình', client: 'Minh Quân', status: 'Chờ cọc' },
    ],
    link: 'shotbook.app/ten-cua-ban',
    share: 'Chia sẻ link',
  },
  benefitsTitle: 'Shotbook giúp gì cho bạn',
  benefits: [
    { key: 'fast', title: 'Bớt nhắn tin qua lại' },
    { key: 'money', title: 'Tiền vào thẳng tài khoản của bạn' },
    { key: 'calendar', title: 'Không lo trùng lịch' },
  ],
  /** Chưa chốt giá (docs/00): không ghi "miễn phí" cho tới khi có quyết định. */
  signUpCta: 'Dùng thử ngay',
  haveAccount: 'Đã có tài khoản?',
  noAccount: 'Chưa có tài khoản?',
  createAccount: 'Tạo tài khoản',
  back: 'Quay lại',
  signUpTitle: 'Tạo tài khoản',
  signUpBody:
    'Nhập email, Shotbook sẽ gửi mã 6 số. Sau đó bạn thiết lập trang đặt lịch trong 3 bước.',
  signInTitle: 'Đăng nhập',
  signInBody: 'Nhập email bạn đã đăng ký. Shotbook gửi mã 6 số, không cần mật khẩu.',
  emailPlaceholder: 'ban@example.com',
  codeTitle: 'Nhập mã trong email',
  email: 'Email',
  emailInvalid: 'Email chưa đúng định dạng.',
  sendCode: 'Gửi mã',
  codeSentTo: (email: string) => `Shotbook đã gửi mã tới ${email}. Mã dùng được trong 10 phút.`,
  code: 'Mã 6 số trong email',
  codeInvalid: 'Mã gồm 6 chữ số.',
  /** Thông điệp trung tính — không tiết lộ email có tồn tại hay không (M1). */
  codeRejected: 'Mã không đúng hoặc đã hết hạn. Thử lại hoặc gửi mã mới.',
  verify: 'Xác nhận mã',
  resend: 'Gửi lại mã',
  resendIn: (time: string) => `Gửi lại mã sau ${time}`,
  checkSpam: 'Không thấy email? Xem mục Spam hoặc Quảng cáo.',
  changeEmail: 'Đổi email',
  reauthBody:
    'Để bảo vệ tiền cọc, hãy đăng nhập lại bằng mã gửi tới email hoặc bằng Google trước khi đổi thông tin quan trọng.',
  /** Theo hướng dẫn nhận diện của Google: "Tiếp tục với Google" + logo chữ G nhiều màu. */
  continueWithGoogle: 'Tiếp tục với Google',
  or: 'hoặc',
  rateLimited: 'Bạn đã thử quá nhiều lần. Đợi vài phút rồi thử lại.',
  network: 'Chưa kết nối được. Kiểm tra mạng rồi thử lại.',
  wrongAccount:
    'Đây không phải tài khoản Google bạn đang dùng. Bạn đã được đăng xuất, hãy đăng nhập lại.',
  loadFailed: 'Chưa tải được tài khoản của bạn. Thử lại nhé.',
} as const;
