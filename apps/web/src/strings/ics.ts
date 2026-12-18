export const icsStrings = {
  summary: (packageName: string, photographer: string) => `${packageName} · ${photographer}`,
  description: 'Lịch chụp đặt qua Shotbook. Liên hệ nhiếp ảnh gia nếu cần đổi giờ.',
  filename: 'lich-chup.ics',
} as const;
