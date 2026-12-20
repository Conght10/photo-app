import type { Catalog } from './customer-discovery-types';

/** Dữ liệu mẫu cho Khám phá (không phải số liệu thật, CLAUDE.md §3). Vùng 4 (Cần Thơ) cố ý không có thợ để thử trạng thái rỗng. */
export const mockCatalog: Catalog = {
  regions: [
    { id: 1, name: 'Hà Nội' },
    { id: 2, name: 'TP. Hồ Chí Minh' },
    { id: 3, name: 'Đà Nẵng' },
    { id: 4, name: 'Cần Thơ' },
    { id: 5, name: 'Đà Lạt' },
  ],
  categories: [
    { id: 1, slug: 'chan-dung', name: 'Chân dung', photoUrl: null },
    { id: 2, slug: 'cap-doi', name: 'Cặp đôi', photoUrl: null },
    { id: 3, slug: 'gia-dinh', name: 'Gia đình', photoUrl: null },
    { id: 4, slug: 'su-kien', name: 'Sự kiện', photoUrl: null },
    { id: 5, slug: 'san-pham', name: 'Sản phẩm', photoUrl: null },
    { id: 6, slug: 'cuoi', name: 'Cưới', photoUrl: null },
  ],
  styles: [
    { id: 1, slug: 'tu-nhien', name: 'Tự nhiên' },
    { id: 2, slug: 'phim', name: 'Phim' },
  ],
};

export type MockPhotographer = {
  slug: string;
  displayName: string;
  tagline: string | null;
  regionIds: number[];
  categoryIds: number[];
  verified: boolean;
  /** Giá các gói đang nhận (đồng). */
  prices: number[];
  rating: { score: number | null; count: number };
  /** Số ngày kể từ hôm nay (0 = hôm nay) mà thợ còn giờ trống, trong 60 ngày. */
  freeOffsets: number[];
  photoCount: number;
};

export const MOCK_NO_PHOTO_SLUG = 'chua-co-anh';

export const mockPhotographers: MockPhotographer[] = [
  {
    slug: 'minh-anh',
    displayName: 'Nguyễn Minh Anh',
    tagline: 'Chân dung và cặp đôi, ánh sáng tự nhiên',
    regionIds: [1],
    categoryIds: [1, 2],
    verified: true,
    prices: [500_000, 1_500_000, 2_500_000],
    rating: { score: 4.8, count: 12 },
    freeOffsets: [2, 3, 5, 6, 9, 10, 17, 30],
    photoCount: 30,
  },
  {
    slug: 'thu-ha',
    displayName: 'Lê Thu Hà',
    tagline: 'Ảnh gia đình, trẻ em',
    regionIds: [1],
    categoryIds: [3, 1],
    verified: false,
    prices: [1_200_000, 3_000_000],
    rating: { score: null, count: 2 },
    freeOffsets: [1, 4, 8],
    photoCount: 9,
  },
  {
    slug: 'quoc-bao',
    displayName: 'Trần Quốc Bảo',
    tagline: 'Sự kiện và sản phẩm',
    regionIds: [1, 2],
    categoryIds: [4, 5],
    verified: true,
    prices: [800_000, 4_500_000],
    rating: { score: 4.5, count: 5 },
    freeOffsets: [],
    photoCount: 12,
  },
  {
    slug: 'hoai-nam',
    displayName: 'Phạm Hoài Nam',
    tagline: null,
    regionIds: [2],
    categoryIds: [6, 2],
    verified: false,
    prices: [6_000_000, 12_000_000],
    rating: { score: null, count: 0 },
    freeOffsets: [5, 6, 12, 13],
    photoCount: 24,
  },
  {
    slug: 'bich-ngoc',
    displayName: 'Võ Bích Ngọc',
    tagline: 'Chân dung phong cách phim',
    regionIds: [2],
    categoryIds: [1],
    verified: true,
    prices: [900_000, 1_800_000],
    rating: { score: 4.9, count: 31 },
    freeOffsets: [0, 1, 7, 8],
    photoCount: 18,
  },
  {
    slug: 'duc-thinh',
    displayName: 'Đặng Đức Thịnh',
    tagline: 'Cặp đôi ngoài trời',
    regionIds: [3],
    categoryIds: [2, 1],
    verified: false,
    prices: [1_000_000],
    rating: { score: null, count: 1 },
    freeOffsets: [3, 10],
    photoCount: 6,
  },
  {
    slug: MOCK_NO_PHOTO_SLUG,
    displayName: 'Hồ Chưa Ảnh',
    tagline: null,
    regionIds: [3],
    categoryIds: [1],
    verified: false,
    prices: [700_000],
    rating: { score: null, count: 0 },
    freeOffsets: [],
    photoCount: 0,
  },
  {
    slug: 'gia-bao',
    displayName: 'Ngô Gia Bảo',
    tagline: 'Đà Lạt, săn mây và cặp đôi',
    regionIds: [5],
    categoryIds: [2, 6],
    verified: true,
    prices: [1_400_000, 3_800_000],
    rating: { score: 4.7, count: 9 },
    freeOffsets: [2, 3, 4, 20, 45],
    photoCount: 15,
  },
];
