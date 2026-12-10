export const todayStrings = {
  header: (day: string) => `Hôm nay, ${day}`,
  needsAction: (n: number) => `Cần xử lý (${n})`,
  upcoming: 'Sắp tới',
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
