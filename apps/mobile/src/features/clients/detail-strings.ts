/** Chuỗi riêng của màn Chi tiết khách (clients/strings.ts do nơi khác quản). */
export const clientDetailStrings = {
  call: 'Gọi',
  zalo: 'Zalo',
  callA11y: (name: string) => `Gọi cho ${name}`,
  zaloA11y: (name: string) => `Nhắn Zalo cho ${name}`,
  totalCollected: 'Tổng đã thu từ khách này',
  history: 'Lịch sử buổi chụp',
  noSessions: 'Chưa có buổi chụp nào.',
  notFound: 'Không tìm thấy khách này.',
  backToList: 'Về danh sách khách',
  privateNote: 'Ghi chú riêng (chỉ bạn thấy)',
  eyebrow: 'Khách',
} as const;

/** Sửa / xoá khách (M8) */
export const clientEditStrings = {
  edit: 'Sửa',
  title: 'Sửa thông tin khách',
  name: 'Tên khách',
  phone: 'Số điện thoại',
  note: 'Ghi chú riêng',
  noteHint: 'Chỉ bạn thấy, khách không thấy.',
  nameRequired: 'Nhập tên khách.',
  nameTooLong: 'Tên tối đa 80 ký tự.',
  phoneRequired: 'Nhập số điện thoại.',
  phoneInvalid: 'Số điện thoại chưa đúng.',
  noteTooLong: 'Ghi chú tối đa 1000 ký tự.',
  save: 'Lưu thay đổi',
  saved: 'Đã lưu thông tin khách',
  delete: 'Xoá khách',
  deleteBlocked: (n: number) =>
    `Khách này còn ${n} lịch chưa kết thúc. Hoàn thành hoặc huỷ các lịch đó trước khi xoá.`,
  deleteTitle: 'Xoá khách này?',
  deleteBody:
    'Khách sẽ biến khỏi danh sách. Các lịch đã chụp vẫn giữ tên và số điện thoại để bạn đối soát tiền.',
  deleteYes: 'Xoá khách',
  deleteKeep: 'Giữ khách',
  deleted: 'Đã xoá khách',
  leaveTitle: 'Bỏ thay đổi?',
  leaveBody: 'Thông tin bạn vừa sửa sẽ mất.',
  leaveYes: 'Bỏ thay đổi',
  leaveStay: 'Tiếp tục sửa',
} as const;
