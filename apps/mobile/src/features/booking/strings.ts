import type { BookingStatus } from '@shotbook/shared';
import type { BookingAction } from '@/lib/booking-actions';
import type { BookingEvent } from '@/lib/booking-model';

/**
 * BẢNG TRẠNG THÁI DUY NHẤT (docs/20 §L3.3): chip, tiêu đề, hàng, banner đều đọc từ đây.
 * ADR-006: không bao giờ nói đã nhận tiền trước khi thợ xác nhận; 'confirmed' không có nghĩa chắc chắn đã cọc.
 */
export const statusLabel: Record<BookingStatus, string> = {
  awaiting_deposit: 'Chờ cọc',
  pending_confirmation: 'Chờ bạn duyệt',
  confirmed: 'Đã xác nhận',
  completed: 'Đã chụp xong',
  cancelled: 'Đã huỷ',
  expired: 'Hết hạn giữ chỗ',
  no_show: 'Khách không đến',
};

/** awaiting_deposit + khách đã bấm "đã chuyển": chờ thợ kiểm tra app ngân hàng. Câu của khách chỉ nằm trong panel. */
export const claimedLabel = 'Chờ bạn xác nhận cọc';

/** Khoá cặp màu `color.status.*` cho từng trạng thái. */
export type StatusTone = 'warning' | 'claimed' | 'success' | 'pending' | 'danger' | 'neutral';
export type StatusIconName = 'clock' | 'bell' | 'check' | 'hourglass' | 'close' | 'user-off';

export const statusTone: Record<BookingStatus, StatusTone> = {
  awaiting_deposit: 'warning',
  pending_confirmation: 'pending',
  confirmed: 'success',
  completed: 'neutral',
  cancelled: 'danger',
  expired: 'neutral',
  no_show: 'danger',
};
export const statusIcon: Record<BookingStatus, StatusIconName> = {
  awaiting_deposit: 'clock',
  pending_confirmation: 'hourglass',
  confirmed: 'check',
  completed: 'check',
  cancelled: 'close',
  expired: 'clock',
  no_show: 'user-off',
};

/** Nhãn + tông + icon cho một lịch (gộp trường hợp khách báo đã chuyển). */
export function statusPresentation(status: BookingStatus, claimed = false) {
  if (claimed && status === 'awaiting_deposit') {
    return { label: claimedLabel, tone: 'claimed' as StatusTone, icon: 'bell' as StatusIconName, claimed: true };
  }
  return {
    label: statusLabel[status],
    tone: statusTone[status],
    icon: statusIcon[status],
    claimed: false,
  };
}

export const actionLabel: Record<BookingAction, string> = {
  confirmDeposit: 'Đã nhận cọc',
  sendPaymentLink: 'Gửi lại link cọc',
  reschedule: 'Dời lịch',
  cancel: 'Huỷ lịch',
  approve: 'Duyệt lịch',
  reject: 'Từ chối lịch',
  sendZaloConfirmation: 'Gửi xác nhận qua Zalo',
  complete: 'Đã chụp xong',
  noShow: 'Khách không đến',
};

/** Lịch sử nói theo ngôi "bạn"; không đổi màu theo bảng trạng thái. */
export const eventLabel: Record<BookingEvent['kind'], string> = {
  created: 'Khách giữ chỗ',
  claimed_paid: 'Khách báo đã chuyển cọc',
  confirmed: 'Bạn xác nhận đã nhận cọc',
  cancelled: 'Đã huỷ',
  rescheduled: 'Đã dời lịch',
  completed: 'Đã chụp xong',
  expired: 'Hết hạn giữ chỗ',
};

export const bookingStrings = {
  claimedTitle: 'Khách báo đã chuyển cọc',
  claimedAt: (time: string) => `Báo lúc ${time}`,
  claimedHint: 'Mở app ngân hàng, tìm giao dịch có nội dung này rồi xác nhận.',
  transferCode: 'Nội dung chuyển khoản',
  copyCode: 'Sao chép mã',
  codeCopied: 'Đã sao chép mã nội dung chuyển khoản.',
  directions: 'Chỉ đường',
  directionsA11y: (place: string) => `Chỉ đường tới ${place}`,
  reminderMessage: (name: string, when: string, expires: string, amount: string, link: string) =>
    `Chào ${name}, lịch chụp ${when} đang được giữ đến ${expires}. Bạn chuyển cọc ${amount} theo link này để giữ chỗ nhé: ${link}`,
  eyebrow: (code: string) => `Lịch · ${code}`,
  shoot: 'Buổi chụp',
  payment: 'Thanh toán',
  remaining: 'Còn lại',
  depositPending: (code: string) => `Cọc (${code}) · chờ bạn xác nhận`,
  confirmDepositCta: (amount: string) => `Đã nhận cọc ${amount}`,
  depositProgressA11y: 'Tiến độ tiền cọc',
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
    'Bạn nhớ báo khách lịch đã huỷ. Tiền cọc (nếu có) bạn tự hoàn theo chính sách của mình.',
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
  manualEyebrow: 'Lịch mới',
  depositPaidHint: 'Ghi nhận là Đã cọc ngay khi lưu',
  manualTitle: 'Tạo lịch thủ công',
  manualHeading: 'Tạo lịch cho khách nhắn riêng',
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
