/** Chuỗi màn Đổi link đặt lịch (BF-12). */
export const slugStrings = {
  title: 'Link đặt lịch',
  current: 'Link hiện tại',
  field: 'Link mới',
  info: 'Link cũ vẫn mở được và tự chuyển sang link mới trong 90 ngày. Mỗi 30 ngày bạn đổi được một lần.',
  cooldown: (days: number) => `Bạn vừa đổi link. Đổi lại được sau ${days} ngày nữa.`,
  same: 'Đây là link hiện tại.',
  available: 'Link còn trống',
  checking: 'Đang kiểm tra…',
  invalid: 'Chỉ dùng chữ thường không dấu, số và dấu gạch ngang (3–30 ký tự).',
  taken: 'Link này đã có người dùng. Thử thêm số hoặc tên vùng.',
  summaryIncomplete: 'Nhập link mới để đổi.',
  save: 'Đổi link',
  confirmTitle: 'Đổi link đặt lịch?',
  confirmBody: (host: string, slug: string) =>
    `Khách sẽ đặt lịch ở ${host}/${slug}. Link cũ tự chuyển sang link mới trong 90 ngày, và bạn chỉ đổi lại được sau 30 ngày.`,
  confirmYes: 'Đổi link',
  confirmKeep: 'Giữ link cũ',
  saved: 'Đã đổi link đặt lịch',
  rowLabel: 'Link đặt lịch',
} as const;
