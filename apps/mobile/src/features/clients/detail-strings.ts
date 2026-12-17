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
