export const calendarStrings = {
  prevWeek: 'Tuần trước',
  nextWeek: 'Tuần sau',
  thisWeek: 'Tuần này',
  dayOff: 'Nghỉ',
  dayA11y: (label: string, count: number, off: boolean) =>
    `${label}${off ? ', ngày nghỉ' : ''}${count > 0 ? `, ${count} lịch` : ''}`,
  emptyDay: 'Ngày này chưa có lịch.',
} as const;
