export const bookingStrings = {
  back: 'Gói chụp',
  backA11y: 'Quay lại danh sách gói chụp',
  meta: (duration: string, price: string, deposit: string) =>
    `${duration} · ${price} · cọc ${deposit}`,
  hours: (h: number) => `${String(h).replace('.', ',')} giờ`,
  pickDay: 'Chọn ngày',
  month: (m: number, y: number) => `Tháng ${m}/${y}`,
  dayA11y: (day: string, count: number) =>
    count === 0 ? `${day}, hết giờ trống` : `${day}, ${count} giờ trống`,
  full: 'Hết',
  pickTime: 'Chọn giờ',
  period: { morning: 'Buổi sáng', afternoon: 'Buổi chiều', evening: 'Buổi tối' },
  vietnamTime: 'Giờ Việt Nam (GMT+7)',
  noSlots: 'Chưa có giờ trống trong 14 ngày tới. Bạn liên hệ thợ để hẹn giờ khác nhé.',
  noSlotsDay: 'Ngày này đã kín lịch. Chọn ngày khác nhé.',
  notChosen: 'Chưa chọn giờ',
  chosen: 'Đã chọn',
  continue: 'Tiếp tục',
  changeTime: 'Đổi giờ',
  customerInfo: 'Thông tin của bạn',
  fullName: 'Họ tên',
  phone: 'Số điện thoại',
  zalo: 'Zalo (nếu khác số trên)',
  location: 'Địa điểm chụp',
  locationPlaceholder: 'Vd. Hồ Gươm, Hà Nội',
  note: 'Ghi chú cho thợ',
  required: 'bắt buộc',
  sensitive: 'Không nhập thông tin nhạy cảm (CCCD, mật khẩu, số thẻ).',
  privacy: 'Tôi đồng ý để nhiếp ảnh gia và Shotbook xử lý thông tin này để đặt lịch.',
  privacyLink: 'Chính sách riêng tư',
  captcha: 'Khu vực xác minh Turnstile',
  total: 'Tổng',
  deposit: 'Cọc giữ lịch',
  depositBar: 'Cọc giữ lịch',
  submit: 'Giữ lịch',
  request: 'Gửi yêu cầu',
  requiresApproval: 'Thợ xác nhận trước khi bạn chuyển cọc',
  nextStep: 'Bước tiếp theo: chuyển cọc bằng mã VietQR. Thợ xác nhận khi nhận được tiền.',
  sending: 'Đang giữ lịch…',
  captchaWaiting: 'Đợi phần xác minh bên dưới hoàn tất rồi bấm lại nhé.',
  captchaFailed: 'Chưa tải được phần xác minh. Tải lại trang rồi thử lại.',
  nameRequired: 'Nhập họ tên.',
  phoneInvalid: 'Số điện thoại chưa đúng (vd. 0912 345 678).',
  privacyRequired: 'Bạn cần đồng ý để tiếp tục.',
} as const;

/** Mã lỗi từ API (docs/04) → câu tiếng Việt nói rõ chuyện gì và làm gì tiếp. */
const bookingErrors: Record<string, string> = {
  SLOT_TAKEN: 'Giờ này vừa có người đặt. Chọn giờ khác nhé.',
  HOLD_LIMIT:
    'Chưa giữ lịch được: số điện thoại này đang có lịch chờ cọc, hoặc thợ đang kín lịch chờ. Liên hệ thợ qua Zalo nhé.',
  TOO_SOON: 'Giờ này quá gần, thợ cần được báo trước. Chọn giờ muộn hơn nhé.',
  TOO_FAR: 'Chỉ đặt được trong vòng 180 ngày tới.',
  CAPTCHA: 'Chưa xác minh được. Làm lại phần xác minh rồi bấm Giữ lịch.',
  RATE_LIMITED: 'Bạn gửi hơi nhiều lần. Đợi một lúc rồi thử lại nhé.',
  VALIDATION: 'Thông tin chưa hợp lệ. Kiểm tra lại họ tên và số điện thoại.',
  NOT_FOUND: 'Gói chụp này không còn nhận đặt. Quay lại trang thợ để chọn gói khác.',
};

export function bookingErrorText(code: string | null): string {
  return (code && bookingErrors[code]) || 'Chưa gửi được. Kiểm tra kết nối mạng rồi thử lại.';
}
