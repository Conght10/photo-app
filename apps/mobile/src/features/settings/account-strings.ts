/** Chuỗi Bảo mật + Xoá tài khoản (BF-13, BR-12). */
export const accountStrings = {
  groupSecurity: 'Bảo mật',
  signOutAll: 'Đăng xuất mọi máy',
  signOutAllValue: 'Mọi máy sẽ phải đăng nhập lại',
  signOutAllTitle: 'Đăng xuất khỏi mọi máy?',
  signOutAllBody: 'Kể cả máy này. Bạn đăng nhập lại bằng mã gửi qua email là dùng tiếp được.',
  signOutAllYes: 'Đăng xuất mọi máy',
  signOutAllKeep: 'Ở lại',
  signOutAllFailed: 'Chưa đăng xuất được. Kiểm tra kết nối rồi thử lại.',
  deleteAccount: 'Xoá tài khoản',
  /** Màn xoá tài khoản */
  deleteTitle: 'Xoá tài khoản',
  deleteWarn:
    'Link đặt lịch và hồ sơ của bạn ngừng hoạt động ngay. Khách và lịch của bạn bị xoá hẳn sau 30 ngày. Việc này không hoàn tác được.',
  upcoming: (n: number) =>
    `Bạn còn ${n} lịch sắp tới. Hãy báo khách trước để họ không đến buổi chụp.`,
  typeLabel: 'Gõ XOA để tiếp tục',
  typeHint: 'Gõ đúng chữ XOA, không dấu.',
  typeWrong: 'Gõ đúng chữ XOA để tiếp tục.',
  next: 'Tiếp tục',
  reauthBody: 'Để bảo vệ tài khoản, hãy xác nhận lại đây là bạn trước khi xoá.',
  reauthMailTo: (email: string) => `Mã sẽ gửi tới ${email}`,
  finalTitle: 'Xoá tài khoản này?',
  finalBody: 'Bạn sẽ bị đăng xuất khỏi mọi máy. Việc này không hoàn tác được.',
  finalYes: 'Xoá tài khoản',
  finalKeep: 'Giữ tài khoản',
} as const;
