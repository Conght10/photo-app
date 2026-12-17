/** Chuỗi màn Tài khoản nhận cọc + bước 3 thiết lập (BankForm). Tách khỏi settings/strings.ts để Đợt 3 sở hữu riêng. */
export const bankStrings = {
  /** Đổi tài khoản nhận cọc (BF-11, BR-12) */
  bankTitle: 'Tài khoản nhận cọc',
  bankCurrent: (bank: string, last4: string, name: string) =>
    `Hiện tại: ${bank} ••••${last4} · ${name}`,
  bank: 'Ngân hàng',
  bankSearch: 'Tìm ngân hàng',
  bankRequired: 'Chọn ngân hàng.',
  accountNo: 'Số tài khoản',
  accountNoInvalid: 'Số tài khoản gồm 4–19 chữ số.',
  accountName: 'Tên chủ tài khoản',
  accountNameHint: 'Tự chuyển thành chữ in hoa không dấu như trên thẻ.',
  accountNameInvalid: 'Nhập tên chủ tài khoản.',
  review: 'Kiểm tra lại',
  reviewBody: 'Khách sẽ chuyển cọc vào tài khoản này. Sai số tài khoản = mất tiền cọc.',
  save: 'Lưu tài khoản',
  saved: 'Đã đổi tài khoản nhận cọc. Bạn sẽ nhận email thông báo.',
  edit: 'Sửa',
  later: 'Để sau',
} as const;
