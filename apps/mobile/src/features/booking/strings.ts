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

/** Nhãn ngôi khách (docs/20 §3.3, K5/K7/K8): cùng cặp màu và icon, chỉ đổi lời. */
export const customerStatusLabel: Record<BookingStatus, string> = {
  awaiting_deposit: 'Chờ bạn chuyển cọc',
  pending_confirmation: 'Chờ thợ duyệt',
  confirmed: 'Đã xác nhận',
  completed: 'Đã chụp xong',
  cancelled: 'Đã huỷ',
  expired: 'Hết hạn giữ chỗ',
  no_show: 'Không đến buổi chụp',
};
/** Khách đã báo chuyển: không bao giờ "Đã thanh toán" (ADR-006). */
export const customerClaimedLabel = 'Chờ thợ xác nhận cọc';

export type StatusAudience = 'owner' | 'customer';

/** Nhãn + tông + icon cho một lịch (gộp trường hợp khách báo đã chuyển). */
export function statusPresentation(
  status: BookingStatus,
  claimed = false,
  audience: StatusAudience = 'owner',
) {
  const customer = audience === 'customer';
  if (claimed && status === 'awaiting_deposit') {
    return {
      label: customer ? customerClaimedLabel : claimedLabel,
      tone: 'claimed' as StatusTone,
      icon: 'bell' as StatusIconName,
      claimed: true,
    };
  }
  return {
    label: (customer ? customerStatusLabel : statusLabel)[status],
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
  approve: 'Duyệt',
  reject: 'Từ chối',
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
  awaiting_deposit: 'Bạn đã duyệt, chờ khách chuyển cọc',
  approval_expired: 'Hết hạn chờ duyệt',
};

export const bookingStrings = {
  /** Chi tiết lịch */
  eyebrow: 'Lịch chụp',
  /** Panel khách báo (E1): lời của khách chỉ nằm ở đây (ADR-006). */
  claimedTitle: (time: string) => `Khách báo đã chuyển lúc ${time}`,
  claimedAmountCaption: 'Cọc theo lịch',
  claimedHint: 'Mở app ngân hàng, tìm giao dịch có nội dung này. Thấy tiền rồi thì xác nhận bên dưới.',
  transferCode: 'Nội dung chuyển khoản',
  copyCode: 'Sao chép mã',
  codeCopied: 'Đã sao chép nội dung chuyển khoản',
  directions: 'Chỉ đường',
  directionsA11y: (place: string) => `Chỉ đường tới ${place}`,
  reminderMessage: (name: string, when: string, expires: string, amount: string, link: string) =>
    `Chào ${name}, lịch chụp ${when} đang được giữ đến ${expires}. Bạn chuyển cọc ${amount} theo link này để giữ chỗ nhé: ${link}`,
  shoot: 'Buổi chụp',
  payment: 'Thanh toán',
  total: 'Tổng',
  deposit: 'Cọc',
  depositClaimedCaption: 'Khách báo đã chuyển, chờ bạn xác nhận',
  paid: 'Đã thu',
  remaining: 'Còn phải thu',
  depositStripeNote: 'Phần sọc là khách báo, bạn chưa xác nhận.',
  confirmDepositCta: (amount: string) => `Đã nhận cọc ${amount}`,
  depositProgressA11y: 'Tiến độ tiền cọc',
  detailTitle: 'Chi tiết lịch',
  notFound: 'Không tìm thấy lịch này.',
  backToToday: 'Về Hôm nay',
  call: 'Gọi',
  zalo: 'Zalo',
  callA11y: (name: string) => `Gọi cho ${name}`,
  zaloA11y: (name: string) => `Nhắn Zalo cho ${name}`,
  location: 'Địa điểm',
  note: 'Ghi chú',
  history: 'Lịch sử',
  /** Một câu giải thích cho lịch đã kết thúc (không còn nút hành động). */
  closedNote: {
    completed: 'Buổi chụp này đã xong.',
    cancelled: 'Lịch này đã huỷ.',
    expired: 'Lịch này hết hạn giữ chỗ nên đã đóng.',
    no_show: 'Khách không đến buổi chụp này.',
  },
  /** BF-04 — gửi lại link cọc: tạo token mới nên link cũ khách đang giữ không mở được nữa. */
  resendTitle: 'Tạo link cọc mới?',
  resendBody:
    'Link cũ khách đang giữ sẽ không mở được nữa. Bạn gửi link mới cho khách qua Zalo hoặc tin nhắn.',
  resendYes: 'Tạo link và gửi',
  resendNo: 'Để link cũ',
  resendDone: 'Đã tạo link mới. Link cũ không còn mở được.',
  resendMessage: (name: string, when: string, amount: string, link: string) =>
    `Chào ${name}, đây là link cọc mới cho buổi chụp ${when}. Bạn chuyển cọc ${amount} theo link này nhé: ${link}`,
  cancelConfirmTitle: 'Huỷ lịch này?',
  cancelConfirmBody:
    'Bạn nhớ báo khách lịch đã huỷ. Tiền cọc (nếu có) bạn tự hoàn theo chính sách của mình.',
  cancelConfirmYes: 'Huỷ lịch',
  keep: 'Giữ lịch',
  rejectConfirmTitle: 'Từ chối lịch này?',
  rejectConfirmBody: 'Bạn nhớ báo khách để họ biết lịch này đã bị từ chối.',
  rejectConfirmYes: 'Từ chối lịch',
  noShowConfirmTitle: 'Khách không đến buổi chụp này?',
  noShowConfirmBody: 'Lịch sẽ chuyển sang "Khách không đến".',
  noShowConfirmYes: 'Khách không đến',
  noShowKeep: 'Chưa phải',
  statusA11y: (label: string) => `Trạng thái: ${label}`,
  /** Kết quả thao tác (Toast) */
  done: {
    approved: 'Đã duyệt lịch',
    completed: 'Đã ghi nhận buổi chụp xong',
    noShow: 'Đã ghi nhận khách không đến',
    cancelled: 'Đã huỷ lịch',
  },
  approvedLinkToast: 'Đã duyệt. Gửi link để khách chuyển cọc.',
  /** M6 — xác nhận cọc: nút ở màn → nút trong hộp (2 chạm) */
  depositTitle: 'Bạn đã thấy tiền vào tài khoản chưa?',
  depositBody: (code: string) =>
    `Nội dung chuyển khoản ${code}. Lịch sẽ chuyển sang "Đã xác nhận".`,
  depositAmount: 'Số tiền thực nhận',
  depositAmountError: 'Nhập số tiền lớn hơn 0 ₫.',
  depositNotYet: 'Chưa nhận',
  depositConfirm: (amount: string) => `Đã nhận ${amount}`,
  depositConfirmNoAmount: 'Đã nhận cọc',
  depositDone: 'Đã ghi nhận cọc. Lịch đã xác nhận.',
  zaloSuggest: 'Gửi xác nhận qua Zalo',
  zaloCopied: 'Đã sao chép tin nhắn. Dán vào Zalo để gửi khách.',
  zaloMessage: (name: string, amount: string, when: string, link: string) =>
    `Chào ${name}, mình đã nhận cọc ${amount} cho buổi chụp ${when}. Chi tiết: ${link}`,
  /** M7 — tạo lịch */
  manualEyebrow: 'Lịch mới',
  manualHeading: 'Tạo lịch cho khách',
  manualIntro: 'Dùng khi khách nhắn riêng, không qua link đặt lịch.',
  closeA11y: 'Đóng',
  leaveTitle: 'Bỏ lịch đang tạo?',
  leaveBody: 'Thông tin bạn vừa nhập sẽ mất.',
  leaveYes: 'Bỏ lịch này',
  leaveStay: 'Tiếp tục nhập',
  client: 'Khách',
  clientSearch: 'Tìm theo tên hoặc số điện thoại',
  clientMore: 'Gõ tên hoặc số điện thoại để tìm thêm khách.',
  clientNew: 'Khách mới',
  clientName: 'Tên khách',
  clientPhone: 'Số điện thoại',
  phoneInvalid: 'Số điện thoại chưa đúng.',
  nameRequired: 'Nhập tên khách.',
  pickClient: 'Chọn một khách hoặc tạo khách mới.',
  package: 'Gói chụp',
  customPackage: 'Gói khác',
  customName: 'Tên gói',
  customPrice: 'Giá (₫)',
  priceInvalid: 'Giá phải lớn hơn 0 ₫.',
  pickPackage: 'Chọn gói chụp.',
  change: 'Đổi',
  pickExisting: 'Chọn khách đã có',
  noMatch: 'Không tìm thấy khách này.',
  dateTime: 'Ngày và giờ',
  dateA11y: (day: string) => `Chọn ngày ${day}`,
  freeTimes: 'Giờ còn trống',
  otherTime: 'Giờ khác',
  noFreeTimes: 'Ngày này đã hết giờ trống. Bấm "Giờ khác" để tự nhập giờ.',
  conflictWith: (name: string, range: string) => `Trùng với lịch của ${name} (${range}).`,
  summary: (day: string, range: string, pkg: string) => `${day} · ${range} · ${pkg}`,
  summaryIncomplete: 'Chọn khách, gói chụp và giờ để lưu.',
  time: 'Giờ bắt đầu',
  timeInvalid: 'Nhập giờ dạng 09:30.',
  timePlaceholder: '09:30',
  outsideHours: 'Ngoài giờ rảnh của bạn, vẫn có thể lưu.',
  depositState: 'Tiền cọc',
  depositPaid: 'Khách đã cọc rồi',
  depositPaidHint: 'Lịch sẽ ghi nhận đã nhận cọc ngay khi lưu.',
  depositReceived: 'Số tiền đã nhận (₫)',
  saveBooking: 'Lưu lịch',
} as const;
