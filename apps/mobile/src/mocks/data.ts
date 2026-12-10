/**
 * Dữ liệu GIẢ cho phát triển UI trước khi nối Supabase. Không phải dữ liệu khách thật.
 * Thời gian tạo tương đối so với lúc mở app để màn "Hôm nay" luôn có nội dung.
 */
import type { BookingEvent, OwnerBooking } from '@/lib/booking-model';

const HOUR = 3_600_000;

export type MockProfile = {
  displayName: string;
  slug: string;
  appUrl: string;
  bank: { bin: string; accountLast4: string; accountName: string } | null;
  bankChangedAt: string | null;
  pushEnabled: boolean;
  plan: 'free' | 'pro';
};

export type MockClient = {
  id: string;
  name: string;
  phone: string;
  privateNote: string | null;
};

export type MockPackage = {
  id: string;
  name: string;
  priceVnd: number;
  durationMin: number;
  depositPercent: number;
};

export const mockProfile: MockProfile = {
  displayName: 'Nguyễn An',
  slug: 'nguyen-an',
  appUrl: 'https://shotbook.app',
  bank: { bin: '970436', accountLast4: '6789', accountName: 'NGUYEN AN' },
  bankChangedAt: null,
  pushEnabled: false,
  plan: 'free',
};

export const mockPackages: MockPackage[] = [
  {
    id: 'p1',
    name: 'Chân dung ngoài trời',
    priceVnd: 1_500_000,
    durationMin: 120,
    depositPercent: 30,
  },
  { id: 'p2', name: 'Ảnh gia đình', priceVnd: 2_200_000, durationMin: 90, depositPercent: 30 },
  { id: 'p3', name: 'Kỷ yếu nhóm nhỏ', priceVnd: 3_000_000, durationMin: 180, depositPercent: 50 },
];

export const mockClients: MockClient[] = [
  { id: 'c1', name: 'Trần Bảo', phone: '+84912345678', privateNote: 'Thích tông ảnh ấm' },
  { id: 'c2', name: 'Lê Minh', phone: '+84987654321', privateNote: null },
  { id: 'c3', name: 'Phạm Dung', phone: '+84909123456', privateNote: null },
  { id: 'c4', name: 'Ngô Hà', phone: '+84358123456', privateNote: 'Đi cùng em bé 2 tuổi' },
];

/** Mốc "bây giờ" khi tạo mock — làm tròn về đầu giờ để thời gian hiển thị gọn. */
export const MOCK_NOW = Math.floor(Date.now() / HOUR) * HOUR;

function at(offsetHours: number): string {
  return new Date(MOCK_NOW + offsetHours * HOUR).toISOString();
}

function make(
  id: string,
  client: MockClient,
  pkg: MockPackage,
  startOffsetH: number,
  over: Partial<OwnerBooking>,
): OwnerBooking {
  const depositVnd = Math.ceil((pkg.priceVnd * pkg.depositPercent) / 100 / 1000) * 1000;
  return {
    id,
    clientId: client.id,
    clientName: client.name,
    clientPhone: client.phone,
    packageName: pkg.name,
    startsAt: at(startOffsetH),
    endsAt: at(startOffsetH + pkg.durationMin / 60),
    location: 'Hồ Gươm, Hà Nội',
    note: null,
    totalVnd: pkg.priceVnd,
    depositVnd,
    paidVnd: 0,
    depositCode: `SB${id.toUpperCase().padEnd(6, 'X').slice(0, 6)}`,
    publicToken: `mock${id}`.padEnd(32, '0'),
    status: 'awaiting_deposit',
    holdExpiresAt: null,
    claimedPaidAt: null,
    ...over,
  };
}

const [c1, c2, c3, c4] = mockClients as [MockClient, MockClient, MockClient, MockClient];
const [p1, p2, p3] = mockPackages as [MockPackage, MockPackage, MockPackage];

export const mockBookings: OwnerBooking[] = [
  make('k7m2q9', c1, p1, 26, {
    holdExpiresAt: at(20),
    claimedPaidAt: at(-1),
    note: 'Muốn chụp lúc nắng nhẹ',
  }),
  make('l8n3r4', c2, p2, 3, { status: 'confirmed', paidVnd: 660_000 }),
  make('m9p4s5', c3, p3, 50, { status: 'awaiting_deposit', holdExpiresAt: at(1) }),
  make('n2q5t6', c4, p1, 74, { status: 'pending_confirmation', location: null }),
  make('p3r6u7', c1, p2, -20, { status: 'confirmed', paidVnd: 660_000 }),
  make('q4s7v8', c2, p1, -170, { status: 'completed', paidVnd: 1_500_000 }),
];

export const mockEvents: BookingEvent[] = mockBookings.flatMap((b) => {
  const events: BookingEvent[] = [
    { id: `${b.id}-1`, bookingId: b.id, at: at(-30), kind: 'created' },
  ];
  if (b.claimedPaidAt)
    events.push({ id: `${b.id}-2`, bookingId: b.id, at: b.claimedPaidAt, kind: 'claimed_paid' });
  if (b.status === 'confirmed' || b.status === 'completed')
    events.push({ id: `${b.id}-3`, bookingId: b.id, at: at(-24), kind: 'confirmed' });
  if (b.status === 'completed')
    events.push({ id: `${b.id}-4`, bookingId: b.id, at: b.endsAt, kind: 'completed' });
  return events;
});

/** Ngày nghỉ (time_off) mẫu — tính bằng ngày lịch địa phương. */
export const mockTimeOffDays = new Set<string>();

/** Slug đã có người dùng hoặc bị chặn — mô phỏng kiểm tra trùng ở M2. */
export const mockTakenSlugs = new Set(['admin', 'api', 'demo-photographer', 'nguyen-an']);

/** Giờ rảnh mẫu (khớp seed.sql): T2–T7, 08:00–11:30 và 14:00–18:00. weekday 0 = CN. */
export const mockAvailability: { weekday: number; start: string; end: string }[] = [
  1, 2, 3, 4, 5, 6,
].flatMap((weekday) => [
  { weekday, start: '08:00', end: '11:30' },
  { weekday, start: '14:00', end: '18:00' },
]);
