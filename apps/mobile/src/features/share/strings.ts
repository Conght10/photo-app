export const shareStrings = {
  /** Sau thiết lập: khoảnh khắc hoàn tất. */
  doneEyebrow: 'Xong bước cuối',
  doneTitle: 'Trang đặt lịch đã sẵn sàng',
  /** Mở từ Cài đặt. */
  title: 'Link đặt lịch của bạn',
  body: 'Gửi link này cho khách qua Zalo hoặc Facebook, hoặc cho khách quét mã QR. Khách tự chọn giờ và giữ lịch.',
  copy: 'Sao chép link',
  copied: 'Đã sao chép link',
  share: 'Gửi cho khách',
  shareMessage: (link: string) => `Đặt lịch chụp với mình tại: ${link}`,
  qrA11y: 'Mã QR của link đặt lịch',
  done: 'Xong',
} as const;
