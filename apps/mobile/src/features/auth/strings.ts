export const authStrings = {
  appName: 'Shotbook',
  tagline: 'Lịch chụp & cọc VietQR cho thợ ảnh',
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
  changeEmail: 'Đổi email',
  reauthTitle: 'Xác thực lại',
  reauthBody:
    'Để bảo vệ tiền cọc, bạn cần nhập mã gửi tới email trước khi đổi thông tin quan trọng.',
} as const;
