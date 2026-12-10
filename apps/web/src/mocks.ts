import type { BookingStatus } from '@shotbook/shared';

export const mockProfile = {
  displayName: 'Nguyễn An',
  headline: 'Chụp chân dung · Hà Nội',
  bio: 'Lưu lại những khoảnh khắc tự nhiên của bạn bằng những buổi chụp nhẹ nhàng ngoài trời.',
  slug: 'nguyen-an',
  packages: [
    {
      id: 'portrait',
      name: 'Chân dung ngoài trời',
      description: 'Buổi chụp cá nhân tại Hà Nội',
      priceVnd: 1_500_000,
      durationMin: 120,
      depositPercent: 30,
    },
    {
      id: 'family',
      name: 'Ảnh gia đình',
      description: 'Buổi chụp dành cho gia đình',
      priceVnd: 2_400_000,
      durationMin: 120,
      depositPercent: 30,
    },
  ],
};

export const mockAvailability = {
  timeZone: 'Asia/Ho_Chi_Minh',
  rules: [
    { weekday: 1, startTime: '08:00', endTime: '11:00' },
    { weekday: 2, startTime: '08:00', endTime: '11:00' },
    { weekday: 3, startTime: '14:00', endTime: '17:00' },
    { weekday: 4, startTime: '08:00', endTime: '11:00' },
    { weekday: 5, startTime: '14:00', endTime: '17:00' },
    { weekday: 6, startTime: '08:00', endTime: '12:00' },
  ],
  timeOff: [],
  busy: [{ startsAt: new Date('2026-12-12T02:00:00Z'), endsAt: new Date('2026-12-12T04:00:00Z') }],
  bufferMin: 30,
  minNoticeHours: 2,
} as const;

export type MockPaymentStatus = BookingStatus | 'awaiting_deposit_claimed';
export type MockPayment = {
  status: MockPaymentStatus;
  holdExpiresAt: string;
  startsAt: string;
  totalVnd: number;
  depositVnd: number;
};

const basePayment: MockPayment = {
  status: 'awaiting_deposit',
  holdExpiresAt: '2026-12-18T08:30:00.000Z',
  startsAt: '2026-12-18T02:00:00.000Z',
  totalVnd: 1_500_000,
  depositVnd: 450_000,
};
const mockPayments: Record<string, MockPayment> = {
  'awaiting-claimed': { ...basePayment, status: 'awaiting_deposit_claimed' },
  awaiting: basePayment,
  'pending-confirmation': { ...basePayment, status: 'pending_confirmation' },
  confirmed: { ...basePayment, status: 'confirmed' },
  expired: { ...basePayment, status: 'expired' },
  cancelled: { ...basePayment, status: 'cancelled' },
  completed: { ...basePayment, status: 'completed' },
  'no-show': { ...basePayment, status: 'no_show' },
};

export function getMockPayment(token: string): MockPayment | undefined {
  const key = Object.keys(mockPayments).find((candidate) => token.startsWith(candidate));
  return key === undefined ? undefined : mockPayments[key];
}

export const mockBank = {
  bin: '970436',
  accountNo: '0123456789',
  accountName: 'NGUYEN VAN A',
  addInfo: 'SB7K2M9Q',
} as const;
