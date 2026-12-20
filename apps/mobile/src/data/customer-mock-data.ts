import type { AvailabilityRule } from '@shotbook/shared';
import type { PhotographerPage } from './customer-types';

/** Dữ liệu mẫu phía khách (không phải số liệu thật, CLAUDE.md §3). */
export const MOCK_SLUG = 'minh-anh';
export const MOCK_SELF_SLUG = 'cua-toi';

export const mockBank = {
  bankBin: '970436',
  accountNo: '0123456789',
  accountName: 'NGUYEN MINH ANH',
} as const;

/** T2–T7, 08:00–11:30 và 14:00–18:00 (giống mock phía thợ). weekday 0 = CN. */
export const mockRules: AvailabilityRule[] = [1, 2, 3, 4, 5, 6].flatMap((weekday) => [
  { weekday, startTime: '08:00', endTime: '11:30' },
  { weekday, startTime: '14:00', endTime: '18:00' },
]);

export const mockPhotographerPage = (slug: string): PhotographerPage => ({
  slug,
  displayName: 'Nguyễn Minh Anh',
  tagline: 'Chân dung và cặp đôi, ánh sáng tự nhiên',
  bio: 'Mình chụp chân dung và ảnh cặp đôi ngoài trời, thích ánh sáng tự nhiên và những khoảnh khắc không dàn dựng.',
  yearsExperience: 5,
  verified: false,
  timezone: 'Asia/Ho_Chi_Minh',
  cancelPolicy: null,
  minNoticeHours: 24,
  holdHours: 6,
  regions: [{ id: 1, name: 'Hà Nội', isPrimary: true }],
  styles: [{ slug: 'tu-nhien', name: 'Tự nhiên' }],
  categories: [
    { id: 1, name: 'Chân dung' },
    { id: 2, name: 'Cặp đôi' },
  ],
  rating: { score: null, count: 0 },
  coverUrl: null,
  avatarUrl: null,
  sampleCount: 0,
  isSelf: slug === MOCK_SELF_SLUG,
  packages: [
    {
      id: 'pk-portrait',
      name: 'Chân dung ngoài trời',
      description: 'Một buổi chụp chân dung ở địa điểm bạn chọn.',
      priceVnd: 1_500_000,
      durationMin: 120,
      depositPercent: 30,
      depositVnd: 450_000,
      includes: {
        categoryId: 1,
        photoCount: 30,
        locationCount: 1,
        deliveryDays: 7,
        extras: [],
      },
    },
    {
      id: 'pk-couple',
      name: 'Cặp đôi',
      description: null,
      priceVnd: 2_500_000,
      durationMin: 180,
      depositPercent: 30,
      depositVnd: 750_000,
      includes: {
        categoryId: 2,
        photoCount: 50,
        locationCount: 2,
        deliveryDays: 10,
        extras: ['Chỉnh màu phim'],
      },
    },
    {
      id: 'pk-trial',
      name: 'Chụp thử 1 giờ',
      description: 'Gặp trước, trao đổi phong cách. Thợ duyệt yêu cầu của bạn.',
      priceVnd: 500_000,
      durationMin: 60,
      depositPercent: 0,
      depositVnd: 0,
      includes: {
        categoryId: null,
        photoCount: null,
        locationCount: null,
        deliveryDays: null,
        extras: [],
      },
    },
    {
      id: 'pk-approval',
      name: 'Chụp kỷ yếu nhóm',
      description: 'Thợ xem lịch và nhu cầu của nhóm rồi mới nhận cọc.',
      priceVnd: 3_000_000,
      durationMin: 120,
      depositPercent: 30,
      depositVnd: 900_000,
      requiresApproval: true,
      includes: {
        categoryId: null,
        photoCount: null,
        locationCount: null,
        deliveryDays: null,
        extras: [],
      },
    },
  ],
});
