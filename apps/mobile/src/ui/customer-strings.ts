/** Chuỗi mặc định cho component phía khách (docs/20 §2.27–2.46). Màn có câu riêng thì truyền qua prop. */
export const customerStrings = {
  photographerCard: {
    priceFrom: (price: string) => `Từ ${price}`,
    save: 'Lưu thợ',
    unsave: 'Bỏ lưu',
  },
  rating: {
    none: 'Chưa có đánh giá',
    count: (n: number) => `${n} đánh giá`,
    /** Dạng gọn trên thẻ thợ: "4,9 (32)". */
    compact: (score: string, n: number) => `${score} (${n})`,
    full: (score: string, n: number) => `${score} · ${n} đánh giá`,
    a11y: (score: string, n: number) => `${score} trên 5 sao, ${n} đánh giá`,
    input: {
      starA11y: (n: number) => `${n} sao`,
      result: (n: number) => `${n} trên 5 sao`,
      hint: 'Chọn số sao',
    },
  },
  review: {
    shotMonth: (month: number, year: number) => `Chụp tháng ${month}/${year}`,
    more: 'Xem thêm',
    less: 'Thu gọn',
    photographerReply: 'Thợ trả lời',
    footnote: 'Chỉ khách đã chụp xong qua Shotbook mới viết được đánh giá.',
  },
  verified: { label: 'Đã xác minh', a11yHint: 'Xem Shotbook đã kiểm tra gì' },
  summaryRow: { edit: 'Sửa', change: 'Đổi' },
  priceBar: { from: 'Giá từ', deposit: 'Cọc giữ lịch' },
  weekStrip: {
    dayOff: 'Nghỉ',
    today: 'hôm nay',
    events: (n: number) => `${n} lịch`,
    previousWeek: 'Tuần trước',
    nextWeek: 'Tuần sau',
  },
  freeSlot: {
    free: (duration: string, range: string) => `Trống ${duration} · ${range}`,
    create: '+ Tạo lịch',
  },
  monthCalendar: {
    weekdays: ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'],
    previousMonth: 'Tháng trước',
    nextMonth: 'Tháng sau',
    today: 'hôm nay',
  },
} as const;
