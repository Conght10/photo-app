import { MEDIA_LIMITS } from '@shotbook/shared';
import { mockCategories } from '@/mocks/data';
import { failure } from './media-result';
import type {
  ProfileCatalog,
  PublicProfile,
  PublicProfileRepository,
} from './public-profile-types';

export const mockCatalog: ProfileCatalog = {
  categories: mockCategories,
  regions: [
    { id: 1, name: 'Hà Nội' },
    { id: 2, name: 'TP. Hồ Chí Minh' },
    { id: 3, name: 'Đà Nẵng' },
    { id: 4, name: 'Hải Phòng' },
    { id: 5, name: 'Cần Thơ' },
    { id: 6, name: 'Huế' },
  ],
  styles: [
    { slug: 'tu-nhien', name: 'Tự nhiên' },
    { slug: 'phim', name: 'Phim' },
    { slug: 'toi-gian', name: 'Tối giản' },
    { slug: 'dien-anh', name: 'Điện ảnh' },
  ],
};

export const initialPublicProfile = (): PublicProfile => ({
  displayName: 'Nguyễn Minh Anh',
  bio: '',
  tagline: '',
  yearsExperience: null,
  styleSlugs: [],
  categoryIds: [],
  regionIds: [],
  primaryRegionId: null,
  coverMediaId: null,
  avatarMediaId: null,
});

const unique = <T>(a: readonly T[]) => new Set(a).size === a.length;

/** Mô phỏng quy tắc owner_update_public_profile / owner_set_categories / owner_set_regions. */
export function createMockPublicProfileRepository(
  seed: () => PublicProfile = initialPublicProfile,
) {
  let db = seed();
  const repo: PublicProfileRepository = {
    load: async () => ({ ok: true, value: { ...db } }),
    loadCatalog: async () => ({ ok: true, value: mockCatalog }),
    async save(i) {
      if (i.bio.length > 500 || i.tagline.length > MEDIA_LIMITS.taglineMax)
        return failure('VALIDATION');
      if (i.styleSlugs.length > MEDIA_LIMITS.maxStyles || !unique(i.styleSlugs))
        return failure('VALIDATION');
      if (i.styleSlugs.some((s) => !mockCatalog.styles.some((t) => t.slug === s))) {
        return failure('VALIDATION', 'STYLE_INACTIVE');
      }
      if (/(https?:\/\/|www\.|@)/i.test(i.tagline))
        return failure('VALIDATION', 'CONTENT_REJECTED');
      if (i.categoryIds) {
        if (i.categoryIds.length < 1) return failure('VALIDATION');
        if (i.categoryIds.length > MEDIA_LIMITS.maxCategories) return failure('LIMIT_REACHED');
      }
      if (i.regions) {
        if (i.regions.ids.length < 1) return failure('VALIDATION');
        if (i.regions.ids.length > MEDIA_LIMITS.maxRegions) return failure('LIMIT_REACHED');
        if (!i.regions.ids.includes(i.regions.primaryId)) return failure('VALIDATION');
      }
      db = {
        ...db,
        bio: i.bio.trim(),
        tagline: i.tagline.trim(),
        yearsExperience: i.yearsExperience,
        styleSlugs: i.styleSlugs,
        categoryIds: i.categoryIds ?? db.categoryIds,
        regionIds: i.regions?.ids ?? db.regionIds,
        primaryRegionId: i.regions?.primaryId ?? db.primaryRegionId,
      };
      return { ok: true, value: { blockedReasons: [] } };
    },
  };
  return {
    repo,
    snapshot: () => db,
    reset() {
      db = seed();
    },
    replace(next: Partial<PublicProfile>) {
      db = { ...db, ...next };
    },
  };
}
