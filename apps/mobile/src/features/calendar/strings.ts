export const calendarStrings = {
  monthTitle: (month: number, year: number) => `Tháng ${month}, ${year}`,
  /** Eyebrow: khoảng ngày của tuần đang xem, vd. "7/12 – 13/12". */
  weekRange: (from: string, to: string) => `${from} – ${to}`,
  prevWeekA11y: 'Tuần trước',
  nextWeekA11y: 'Tuần sau',
  backToToday: 'Hôm nay',
  dayOff: 'Nghỉ',
  dayHeading: (weekday: string, date: string, count: number) =>
    count > 0 ? `${weekday} ${date} · ${count} buổi` : `${weekday} ${date}`,
  dayA11y: (label: string, count: number, off: boolean) =>
    `${label}${off ? ', ngày nghỉ' : ''}${count > 0 ? `, ${count} lịch` : ''}`,
  emptyDay: 'Ngày này chưa có lịch.',
  emptyDayOff: 'Ngày nghỉ — khách không đặt được ngày này.',
} as const;
