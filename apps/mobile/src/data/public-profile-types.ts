import type { MediaResult } from './media-result';

/** Danh mục chọn ở M11 (RLS chỉ trả hàng đang dùng). */
export type CatalogItem = { id: number; name: string };
export type StyleTag = { slug: string; name: string };
export type ProfileCatalog = {
  categories: CatalogItem[];
  regions: CatalogItem[];
  styles: StyleTag[];
};

/** Hồ sơ công khai của chính thợ (UC-T02): `profiles.bio` + `photographer_public` + bảng nối. */
export type PublicProfile = {
  displayName: string;
  bio: string;
  tagline: string;
  yearsExperience: number | null;
  styleSlugs: string[];
  categoryIds: number[];
  regionIds: number[];
  primaryRegionId: number | null;
  coverMediaId: string | null;
  avatarMediaId: string | null;
};

export type PublicProfileSave = {
  bio: string;
  tagline: string;
  yearsExperience: number | null;
  styleSlugs: string[];
  /** null = giữ nguyên (không đổi so với đã tải). */
  categoryIds: number[] | null;
  regions: { ids: number[]; primaryId: number } | null;
};

export interface PublicProfileRepository {
  load(): Promise<MediaResult<PublicProfile>>;
  loadCatalog(): Promise<MediaResult<ProfileCatalog>>;
  /** Ghi tuần tự: bio, rồi owner_update_public_profile, owner_set_categories, owner_set_regions. Dừng ở lỗi đầu tiên. */
  save(input: PublicProfileSave): Promise<MediaResult<{ blockedReasons: string[] }>>;
}
