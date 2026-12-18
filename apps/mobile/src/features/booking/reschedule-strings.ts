/** Chuỗi màn Dời lịch (BF-07). */
export const rescheduleStrings = {
  eyebrow: 'Dời lịch',
  current: (when: string) => `Đang là ${when}`,
  newTime: 'Giờ mới',
  save: 'Dời lịch',
  summary: (day: string, range: string, pkg: string) => `${day} · ${range} · ${pkg}`,
  summaryIncomplete: 'Chọn ngày và giờ mới để dời.',
  saved: 'Đã dời lịch',
  zaloSuggest: 'Báo khách qua Zalo',
  zaloCopied: 'Đã sao chép tin nhắn. Dán vào Zalo để báo khách.',
  zaloMessage: (name: string, when: string, link: string) =>
    `Chào ${name}, mình xin dời buổi chụp sang ${when}. Chi tiết: ${link}`,
  unchanged: 'Đây vẫn là giờ hiện tại. Chọn giờ khác để dời.',
  past: 'Giờ này đã qua. Chọn giờ phía sau.',
  tooFar: 'Chỉ dời được trong 180 ngày tới.',
  notMovable: 'Lịch này không dời được nữa.',
  conflict: 'Giờ này vừa có lịch khác. Chọn giờ khác nhé.',
} as const;
