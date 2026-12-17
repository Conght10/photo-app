export const clientsStrings = {
  count: (n: number) => `${n} khách`,
  clientEyebrow: 'Khách',
  search: 'Tìm theo tên hoặc SĐT',
  empty: 'Chưa có khách nào.',
  noMatch: 'Không tìm thấy khách phù hợp.',
  sessions: (n: number) => `${n} buổi chụp`,
  notFound: 'Không tìm thấy khách này.',
  contact: 'Liên hệ',
  privateNote: 'Ghi chú riêng (chỉ bạn thấy)',
  history: 'Lịch sử buổi chụp',
  totalCollected: 'Tổng đã thu',
  noSessions: 'Chưa có buổi chụp nào.',
} as const;
