import type { LocalDate } from '@shotbook/shared';
import type { CustomerResult } from './customer-types';

/**
 * Khám phá · ảnh mẫu · xoá/xuất dữ liệu phía khách (docs/28 §4.2–4.3, §5.3, §8). Tên trường là camelCase của khoá JSON RPC
 * (`public_search_photographers`, `public_discover_home`, `public_get_busy_batch`, `public_list_catalog`, `public_get_media`,
 * `customer_get_deletion_preview`, `customer_request_account_deletion`, `customer_export_my_data`). Không có tiền float.
 */

// ---------------------------------------------------------------- danh mục (public_list_catalog)
export type CatalogRegion = { id: number; name: string };
export type CatalogCategory = {
  id: number;
  slug: string;
  name: string;
  /** Ảnh thể loại do Shotbook chọn (docs/20 §2.28); null = ô xám. */
  photoUrl: string | null;
};
export type CatalogStyle = { id: number; slug: string; name: string };
export type Catalog = {
  regions: CatalogRegion[];
  categories: CatalogCategory[];
  styles: CatalogStyle[];
};

// ---------------------------------------------------------------- tìm kiếm (public_search_photographers)
/** Không có "Đánh giá cao nhất" (docs/25 K1a). */
export const SEARCH_SORTS = ['soonest', 'price_asc', 'price_desc'] as const;
export type SearchSort = (typeof SEARCH_SORTS)[number];

/** Con trỏ mờ do server trả (`{d,h,o,s,n,k,p}`); app chỉ giữ nguyên và gửi lại. */
export type SearchCursor = Readonly<Record<string, string | number | null>>;

export type SearchRequest = {
  /** 2–60 ký tự (đã cắt khoảng trắng). Không có từ khoá thì bắt buộc `regionId`. */
  query?: string;
  regionId?: number;
  /** 1..4 thể loại. */
  categoryIds?: number[];
  /** Ngày chụp trong 60 ngày tới. */
  date?: LocalDate;
  /** 0 ≤ budgetMin ≤ budgetMax ≤ 1_000_000_000 (đồng); lọc theo giá gói. */
  budgetMin?: number;
  budgetMax?: number;
  cursor?: SearchCursor | null;
  /** 1..20, mặc định 12. */
  limit?: number;
  sort?: SearchSort;
  /** Xin số thợ khớp cho nút "Xem {N} thợ" (K1b). */
  withCount?: boolean;
};

export type DiscoveryCard = {
  slug: string;
  displayName: string;
  tagline: string | null;
  avatarUrl: string | null;
  coverUrl: string | null;
  regions: { id: number; name: string }[];
  categories: { slug: string; name: string }[];
  styles: { slug: string; name: string }[];
  /** Giá gói rẻ nhất đang nhận (đồng); null = chưa có gói. */
  minPriceVnd: number | null;
  verified: boolean;
  /** `score` null khi < 3 đánh giá (docs/25 K1). */
  rating: { score: number | null; count: number };
  nextFreeDate: LocalDate | null;
  /**
   * Ngày CÓ giờ trống thật trong 7 ngày tới, theo `public_get_busy_batch` + `shared/slots` (BR-02).
   * Chip "Trống T7, CN" chỉ hiện khi mảng này khác rỗng.
   */
  freeDates: LocalDate[];
  /** Khách đang đăng nhập đã lưu thợ này (`customer_get_saved_ids`); vắng = chưa lưu. */
  saved?: boolean;
};

export type SearchPage = {
  items: DiscoveryCard[];
  nextCursor: SearchCursor | null;
  /** K1a: không hiện tổng số, chỉ biết còn trang sau. */
  hasMore: boolean;
  /** Phiên bản cách xếp hạng; sheet sắp xếp nói rõ khi đang sắp theo giá. */
  rankingVersion: string;
  /** Chỉ khi `withCount`; trần 200. */
  totalCount?: number;
  totalCapped?: boolean;
};

/** `public_discover_home`: mỗi nhóm ≤ 8 thẻ. */
export type DiscoverHome = { freeThisWeekend: DiscoveryCard[] };

// ---------------------------------------------------------------- ảnh mẫu (public_get_media, K2a)
export type PublicMediaItem = {
  id: string;
  /** Bản ≤ 1600px (docs/20 §2.30). */
  url: string | null;
  thumbUrl: string | null;
  categoryId: number | null;
  width: number | null;
  height: number | null;
};
export type MediaPage = {
  items: PublicMediaItem[];
  nextCursor: string | null;
  /** Thể loại có ảnh của thợ này (chip lọc). */
  categories: { id: number; name: string }[];
};
export type MediaRequest = {
  slug: string;
  categoryId?: number | null;
  cursor?: string | null;
  /** ≤ 24. */
  limit?: number;
};

// ---------------------------------------------------------------- xoá tài khoản · xuất dữ liệu (K10)
export type DeletionPreview = {
  upcoming: { awaitingDeposit: number; pendingConfirmation: number; confirmed: number };
  reviewCount: number;
  savedCount: number;
  /** Còn lịch `confirmed` chưa diễn ra → `ACTIVE_BOOKINGS`, khách liên hệ thợ huỷ trước (A4). */
  blockedByActiveBookings: boolean;
  /** Tài khoản kiêm thợ: chỉ xoá phần khách (docs/28 §8.2). */
  isOwner: boolean;
};

export type DataExport = {
  exportedAt: string;
  data: { profile: unknown; bookings: unknown[]; reviews: unknown[]; saved: unknown[] };
  /** Vượt trần 1 MiB / 1.000 lịch → phần còn lại qua hỗ trợ. */
  truncated: boolean;
};

export interface CustomerDiscoveryRepository {
  /** `public_list_catalog()` — vùng, thể loại, phong cách. */
  getCatalog(): Promise<CustomerResult<Catalog>>;
  /** `public_search_photographers` (+ `public_get_busy_batch` để có `freeDates`). VALIDATION khi sai tham số. */
  searchPhotographers(request: SearchRequest): Promise<CustomerResult<SearchPage>>;
  /** `public_discover_home(p_region_id)`. */
  getDiscoverHome(regionId: number | null): Promise<CustomerResult<DiscoverHome>>;
  /** `public_get_media(p_slug, p_category_id, p_cursor, p_limit ≤ 24)`. NOT_FOUND khi hồ sơ không còn. */
  getMedia(request: MediaRequest): Promise<CustomerResult<MediaPage>>;
  /** `customer_get_deletion_preview`. */
  getDeletionPreview(): Promise<CustomerResult<DeletionPreview>>;
  /** `customer_request_account_deletion(p_keep_reviews)`. REAUTH_REQUIRED (quá 10 phút), ACTIVE_BOOKINGS. */
  requestAccountDeletion(keepReviews: boolean): Promise<CustomerResult<undefined>>;
  /** `customer_export_my_data`. RATE_LIMITED (`retryAfterSec`, 1 lần/24 giờ), REAUTH_REQUIRED. */
  exportMyData(): Promise<CustomerResult<DataExport>>;
}
