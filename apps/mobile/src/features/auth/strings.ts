export const authStrings = {
  appName: 'Shotbook',
  tagline: 'Lịch chụp & cọc VietQR cho thợ ảnh',
  /** M1 — giới thiệu. Chỉ nói điều app làm được thật; không số liệu/đánh giá bịa (CLAUDE.md §3). */
  heroTitle: 'Lịch chụp gọn gàng.\nCọc vào thẳng tài khoản.',
  heroBody:
    'Gửi khách một link: họ tự chọn giờ trống và chuyển cọc bằng VietQR. Bạn chỉ cần thấy tiền vào và bấm xác nhận.',
  features: [
    {
      key: 'link',
      title: 'Link đặt lịch của riêng bạn',
      body: 'Khách tự chọn giờ còn trống. Không trùng lịch, không nhắn qua lại.',
    },
    {
      key: 'qr',
      title: 'Cọc qua VietQR',
      body: 'Tiền chuyển thẳng vào tài khoản ngân hàng của bạn. Shotbook không giữ tiền.',
    },
    {
      key: 'bell',
      title: 'Biết ngay việc cần làm',
      body: 'Ai báo đã chuyển cọc, lịch nào sắp hết hạn giữ chỗ — gom về một màn.',
    },
  ],
  preview: {
    label: 'Minh hoạ',
    claimed: 'Khách báo đã chuyển cọc',
    amount: '450.000 ₫ · SB7K2M9Q',
    confirm: 'Xác nhận',
    time: '09:00',
    session: 'Chân dung ngoài trời',
    client: 'Lan Anh · 2 giờ',
    status: 'Đã xác nhận',
  },
  start: 'Bắt đầu bằng email',
  startNote: 'Đăng ký và đăng nhập dùng chung một email. Không cần mật khẩu.',
  back: 'Quay lại',
  emailTitle: 'Email của bạn',
  emailBody: 'Shotbook gửi mã 6 số tới email này để đăng ký hoặc đăng nhập.',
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
