import type { BookingStatus } from '@shotbook/shared';
import type { BookingAction } from '@/lib/booking-actions';
import type { BookingEvent } from '@/lib/booking-model';

/** Nhãn chip trạng thái — docs/05 §2 "Nhãn trạng thái booking". */
export const statusLabel: Record<BookingStatus, string> = {
  awaiting_deposit: 'Chờ cọc',
  pending_confirmation: 'Chờ duyệt',
  confirmed: 'Đã xác nhận',
  completed: 'Hoàn thành',
  cancelled: 'Đã huỷ',
  expired: 'Hết hạn',
  no_show: 'Khách không đến',
};

export const claimedLabel = 'Khách báo đã chuyển';

export const actionLabel: Record<BookingAction, string> = {
  confirmDeposit: 'Đã nhận cọc',
  sendPaymentLink: 'Gửi link cọc',
  reschedule: 'Dời lịch',
  cancel: 'Huỷ lịch',
  approve: 'Duyệt',
  reject: 'Từ chối',
  sendZaloConfirmation: 'Gửi xác nhận qua Zalo',
  complete: 'Hoàn thành',
  noShow: 'Khách không đến',
};

export const eventLabel: Record<BookingEvent['kind'], string> = {
  created: 'Khách giữ lịch',
  claimed_paid: 'Khách báo đã chuyển cọc',
  confirmed: 'Bạn xác nhận đã nhận cọc',
  cancelled: 'Đã huỷ',
  rescheduled: 'Đã dời lịch',
  completed: 'Hoàn thành buổi chụp',
  expired: 'Hết hạn giữ chỗ',
};

export const bookingStrings = {
  claimedTitle: 'Khách báo đã chuyển cọc',
  claimedAt: (time: string) => `Báo lúc ${time}`,
  claimedHint: 'Mở app ngân hàng, tìm giao dịch có nội dung này rồi xác nhận.',
  transferCode: 'Nội dung CK',
  copyCode: 'Sao chép mã',
  codeCopied: 'Đã sao chép mã nội dung chuyển khoản.',
  directions: 'Chỉ đường',
  directionsA11y: (place: string) => `Chỉ đường tới ${place}`,
  reminderMessage: (name: string, when: string, expires: string, amount: string, link: string) =>
    `Chào ${name}, lịch chụp ${when} đang được giữ đến ${expires}. Bạn chuyển cọc ${amount} theo link này để giữ chỗ nhé: ${link}`,
  detailTitle: 'Chi tiết lịch',
  notFound: 'Không tìm thấy lịch này.',
  call: 'Gọi',
  zalo: 'Zalo',
  callA11y: (name: string) => `Gọi cho ${name}`,
  zaloA11y: (name: string) => `Nhắn Zalo cho ${name}`,
  location: 'Địa điểm',
  note: 'Ghi chú',
  total: 'Tổng',
  deposit: (code: string) => `Cọc (${code})`,
  paid: 'Đã thu',
  history: 'Lịch sử',
  notWiredYet: 'Chức năng này sẽ hoạt động khi nối máy chủ.',
  cancelConfirmTitle: 'Huỷ lịch này?',
  cancelConfirmBody:
    'Khách sẽ được báo lịch đã huỷ. Tiền cọc (nếu có) bạn tự hoàn theo chính sách của mình.',
  cancelConfirmYes: 'Huỷ lịch',
  keep: 'Giữ lịch',
  statusA11y: (label: string) => `Trạng thái: ${label}`,
  /** M6 — xác nhận cọc 2 bước */
  depositQuestion: (code: string) => `Bạn đã thấy tiền vào tài khoản với nội dung ${code}?`,
  depositAmount: 'Số tiền thực nhận',
  depositAmountError: 'Nhập số tiền lớn hơn 0.',
  depositNotYet: 'Chưa nhận',
  depositConfirm: 'Xác nhận đã nhận',
  depositReview: (amount: string) =>
    `Ghi nhận đã nhận ${amount}? Lịch sẽ chuyển sang "Đã xác nhận".`,
  depositDone: 'Đã ghi nhận cọc. Lịch đã được xác nhận.',
  zaloSuggest: 'Gửi xác nhận cho khách qua Zalo',
  zaloCopied: 'Đã sao chép tin nhắn — dán vào Zalo để gửi khách.',
  zaloMessage: (name: string, amount: string, when: string, link: string) =>
    `Chào ${name}, mình đã nhận cọc ${amount} cho buổi chụp ${when}. Chi tiết: ${link}`,
  /** M7 — booking thủ công */
  manualTitle: 'Tạo lịch thủ công',
  client: 'Khách',
  clientSearch: 'Tìm khách theo tên hoặc SĐT',
  clientNew: 'Khách mới',
  clientName: 'Tên khách',
  clientPhone: 'Số điện thoại',
  phoneInvalid: 'Số điện thoại chưa đúng.',
  nameRequired: 'Nhập tên khách.',
  pickClient: 'Chọn một khách hoặc tạo khách mới.',
  package: 'Gói chụp',
  customPackage: 'Tuỳ chỉnh',
  customName: 'Tên dịch vụ',
  customPrice: 'Giá (₫)',
  priceInvalid: 'Giá phải là số nguyên dương.',
  pickPackage: 'Chọn gói chụp.',
  change: 'Đổi',
  pickExisting: 'Chọn khách có sẵn',
  noMatch: 'Không tìm thấy khách này.',
  packageMeta: (price: string, duration: string, deposit: string) =>
    `${price} · ${duration} · cọc ${deposit}`,
  dateTime: 'Ngày & giờ',
  dateA11y: (day: string) => `Chọn ngày ${day}`,
  freeTimes: 'Giờ còn trống',
  otherTime: 'Giờ khác',
  noFreeTimes: 'Ngày này không còn giờ rảnh. Chọn "Giờ khác" để nhập tay.',
  conflictWith: (name: string, range: string) => `Trùng với lịch của ${name} (${range}).`,
  summary: (day: string, range: string, pkg: string) => `${day} · ${range} · ${pkg}`,
  summaryIncomplete: 'Chọn khách, gói và giờ để lưu.',
  date: 'Ngày',
  time: 'Giờ bắt đầu (HH:MM)',
  timeInvalid: 'Nhập giờ dạng 09:30.',
  timePlaceholder: '09:30',
  outsideHours: 'Ngoài giờ rảnh của bạn — vẫn có thể lưu.',
  depositState: 'Tiền cọc',
  depositPaid: 'Đã cọc',
  depositNone: 'Chưa cọc',
  depositReceived: 'Số tiền đã nhận (₫)',
  saveBooking: 'Lưu lịch',
} as const;
