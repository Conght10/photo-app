export const todayStrings = {
  month: (m: number) => `Tháng ${m}`,
  headline: (n: number) => (n === 0 ? 'Hôm nay chưa có buổi chụp.' : `Hôm nay, ${n} buổi chụp.`),
  collected: (amount: string) => `Đã thu trong tháng: ${amount}`,
  profileA11y: 'Mở cài đặt',
  needsAction: (n: number) => `Cần xử lý (${n})`,
  bankChanged: 'Tài khoản nhận cọc vừa được đổi. Không phải bạn? Kiểm tra ngay.',
  missingBank: 'Khách chưa thể cọc — thêm tài khoản',
  missingPush: 'Bật thông báo để không lỡ lịch mới',
  empty: 'Chưa có lịch nào. Gửi link đặt lịch cho khách nhé.',
  share: 'Chia sẻ link',
  reason: {
    claimed: 'Khách báo đã chuyển — kiểm tra tài khoản',
    pending: 'Chờ bạn duyệt',
    expiring: (time: string) => `Giữ chỗ hết hạn lúc ${time}`,
    unfinished: 'Buổi chụp đã qua — đánh dấu hoàn thành',
  },
} as const;
