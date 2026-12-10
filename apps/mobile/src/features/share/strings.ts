export const shareStrings = {
  title: 'Link đặt lịch của bạn',
  body: 'Gửi link này cho khách qua Zalo, Facebook hoặc in mã QR để khách tự chọn giờ và giữ lịch.',
  copy: 'Sao chép link',
  share: 'Chia sẻ (Zalo, Messenger…)',
  shareMessage: (link: string) => `Đặt lịch chụp với mình tại: ${link}`,
  qrA11y: 'Mã QR của link đặt lịch',
  done: 'Xong',
} as const;
