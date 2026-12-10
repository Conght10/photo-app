export const authStrings = {
  appName: 'Shotbook',
  tagline: 'Lịch chụp & cọc VietQR cho thợ ảnh',
  /**
   * M1 — trang giới thiệu & đăng ký. Chỉ nói điều app làm được thật (docs/00, BF-01..04);
   * không số liệu, đánh giá hay giá bán chưa chốt (CLAUDE.md §3).
   */
  signIn: 'Đăng nhập',
  eyebrow: 'Dành cho nhiếp ảnh gia tự do',
  heroTitle: 'Khách tự đặt lịch, bạn yên tâm cầm máy',
  heroBody:
    'Gửi một đường link: khách xem gói chụp, chọn giờ còn trống và giữ chỗ bằng VietQR. Mọi buổi chụp nằm gọn trên điện thoại của bạn.',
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
  benefitsTitle: 'Shotbook giúp gì cho bạn',
  benefits: [
    {
      key: 'fast',
      title: 'Bớt nhắn tin qua lại',
      body: 'Khách tự xem gói và chọn giờ, không phải hỏi đi hỏi lại. Khách cũng không cần cài app.',
    },
    {
      key: 'money',
      title: 'Giữ chỗ minh bạch',
      body: 'Mỗi lịch có mã VietQR riêng, tiền chuyển thẳng vào tài khoản của bạn. Shotbook không giữ tiền.',
    },
    {
      key: 'calendar',
      title: 'Không lo trùng lịch',
      body: 'Giờ đã kín tự ẩn khỏi trang đặt lịch. Lịch bạn tự thêm cũng được kiểm tra.',
    },
  ],
  howTitle: 'Bắt đầu trong 3 bước',
  steps: [
    { title: 'Tạo trang của bạn', body: 'Gói chụp, giá và những khung giờ bạn nhận.' },
    { title: 'Gửi link cho khách', body: 'Qua Zalo, Instagram hay Facebook.' },
    { title: 'Xác nhận và đi chụp', body: 'Thấy tiền vào thì bấm xác nhận, lịch được chốt.' },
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
    'Để bảo vệ tiền cọc, bạn cần xác thực lại (mã gửi tới email hoặc Google) trước khi đổi thông tin quan trọng.',
  /** Theo hướng dẫn nhận diện của Google: "Tiếp tục với Google" + logo chữ G nhiều màu. */
  continueWithGoogle: 'Tiếp tục với Google',
  or: 'hoặc',
  rateLimited: 'Bạn thử hơi nhiều lần. Đợi vài phút rồi thử lại.',
  network: 'Chưa kết nối được. Kiểm tra mạng rồi thử lại.',
  wrongAccount:
    'Tài khoản Google vừa chọn không phải tài khoản đang dùng. Đã đăng xuất để an toàn, hãy đăng nhập lại.',
  loadFailed: 'Chưa tải được dữ liệu tài khoản.',
} as const;
