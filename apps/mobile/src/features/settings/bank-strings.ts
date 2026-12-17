/** Chuỗi màn Tài khoản nhận cọc + bước 3 thiết lập (BankForm). Tách khỏi settings/strings.ts để Đợt 3 sở hữu riêng. */
export const bankStrings = {
  /** Đổi tài khoản nhận cọc (BF-11, BR-12) */
  bankTitle: 'Tài khoản nhận cọc',
  bankCurrent: (bank: string, last4: string, name: string) =>
    `Hiện tại: ${bank} ••••${last4} · ${name}`,
  reauthBody: 'Để bảo vệ tiền cọc, hãy xác nhận lại đây là bạn trước khi đổi tài khoản.',
  reauthMailTo: (email: string) => `Mã sẽ gửi tới ${email}`,
  bank: 'Ngân hàng',
  bankPick: 'Chọn ngân hàng',
  bankSearch: 'Tìm ngân hàng',
  bankNoMatch: 'Không thấy ngân hàng nào khớp.',
  bankRequired: 'Chọn ngân hàng.',
  accountNo: 'Số tài khoản',
  accountNoInvalid: 'Số tài khoản gồm 4–19 chữ số.',
  accountName: 'Tên chủ tài khoản',
  accountNameHint: 'Tự chuyển thành chữ in hoa không dấu như trên thẻ.',
  accountNameInvalid: 'Nhập tên chủ tài khoản.',
  review: 'Xem lại thông tin',
  reviewCard: 'Thông tin sẽ lưu',
  reviewBody:
    'Khách sẽ chuyển cọc vào tài khoản này. Nếu sai số tài khoản, tiền cọc sẽ chuyển nhầm người.',
  save: 'Lưu tài khoản',
  saved: 'Đã đổi tài khoản nhận cọc.',
  edit: 'Sửa',
  later: 'Để sau',
} as const;
