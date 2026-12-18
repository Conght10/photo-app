import { REPORT_REASONS, type ReportReason } from '@shotbook/shared';

export const reportStrings = {
  title: 'Báo cáo trang này',
  intro: (name: string) =>
    `Bạn đang báo cáo trang của ${name}. Chúng tôi xem xét từng báo cáo; thông tin liên hệ là tuỳ chọn.`,
  reasonLabel: 'Lý do',
  reasons: {
    scam: 'Lừa đảo (thu cọc rồi không thực hiện)',
    impersonation: 'Mạo danh người khác',
    inappropriate: 'Nội dung không phù hợp',
    other: 'Lý do khác',
  } satisfies Record<ReportReason, string>,
  detailLabel: 'Chi tiết',
  detailHint: 'Nêu rõ điều bạn thấy. Không nhập thông tin nhạy cảm (CCCD, mật khẩu, số thẻ).',
  contactLabel: 'Cách liên hệ lại (tuỳ chọn)',
  contactHint: 'Email hoặc số điện thoại, nếu bạn muốn được phản hồi.',
  captcha: 'Khu vực xác minh Turnstile',
  captchaWaiting: 'Đợi phần xác minh bên dưới hoàn tất rồi bấm gửi lại nhé.',
  captchaFailed: 'Chưa tải được phần xác minh. Tải lại trang rồi thử lại.',
  submit: 'Gửi báo cáo',
  sending: 'Đang gửi…',
  reasonRequired: 'Chọn một lý do.',
  success: 'Đã nhận báo cáo. Cảm ơn bạn, chúng tôi sẽ xem xét.',
  back: 'Quay lại trang thợ',
  required: 'bắt buộc',
  errors: {
    CAPTCHA: 'Chưa xác minh được. Làm lại phần xác minh rồi gửi lại.',
    RATE_LIMITED: 'Bạn đã gửi nhiều báo cáo hôm nay. Thử lại vào ngày mai nhé.',
    VALIDATION: 'Thông tin chưa hợp lệ. Kiểm tra lại lý do và độ dài nội dung.',
    fallback: 'Chưa gửi được. Kiểm tra kết nối mạng rồi thử lại.',
  },
} as const;

export const REPORT_REASON_OPTIONS = REPORT_REASONS;

export function reportErrorText(code: string | null): string {
  const e = reportStrings.errors;
  if (code === 'CAPTCHA' || code === 'RATE_LIMITED' || code === 'VALIDATION') return e[code];
  return e.fallback;
}
