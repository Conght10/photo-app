import { MEDIA_LIMITS } from '@shotbook/shared';
import type { PublicProfile, PublicProfileSave } from '@/data/public-profile-types';
import { publicProfileStrings as s } from './strings';

export const BIO_MAX = 500;

/** Giá trị đang soạn ở M11 (chuỗi cho ô nhập; mảng cho chip). */
export type ProfileForm = {
  bio: string;
  tagline: string;
  years: string;
  styleSlugs: string[];
  categoryIds: number[];
  regionIds: number[];
  primaryRegionId: number | null;
};

export type ProfileFormErrors = Partial<
  Record<'bio' | 'tagline' | 'years' | 'categories' | 'regions' | 'styles', string>
>;

export const toForm = (p: PublicProfile): ProfileForm => ({
  bio: p.bio,
  tagline: p.tagline,
  years: p.yearsExperience === null ? '' : String(p.yearsExperience),
  styleSlugs: p.styleSlugs,
  categoryIds: p.categoryIds,
  regionIds: p.regionIds,
  primaryRegionId: p.primaryRegionId,
});

const sameSet = (a: readonly (number | string)[], b: readonly (number | string)[]) =>
  a.length === b.length && a.every((x) => b.includes(x));

export const isDirty = (a: ProfileForm, b: ProfileForm): boolean =>
  a.bio !== b.bio ||
  a.tagline !== b.tagline ||
  a.years !== b.years ||
  !sameSet(a.styleSlugs, b.styleSlugs) ||
  !sameSet(a.categoryIds, b.categoryIds) ||
  !sameSet(a.regionIds, b.regionIds) ||
  a.primaryRegionId !== b.primaryRegionId;

/**
 * Kiểm trước khi gọi server (server vẫn kiểm lại, BR-40). Thể loại/khu vực: chưa từng chọn thì được để trống
 * (chỉ lưu giới thiệu); đã chọn rồi thì không được bỏ hết (owner_set_* từ chối danh sách rỗng, A3).
 */
export function validateForm(form: ProfileForm, loaded: ProfileForm): ProfileFormErrors {
  const e: ProfileFormErrors = {};
  if (form.bio.length > BIO_MAX) e.bio = s.bioTooLong;
  if (form.tagline.length > MEDIA_LIMITS.taglineMax) e.tagline = s.taglineTooLong;
  if (form.years.trim() !== '') {
    const n = Number(form.years);
    if (!/^\d{1,2}$/.test(form.years.trim()) || n > 60) e.years = s.yearsInvalid;
  }
  if (form.styleSlugs.length > MEDIA_LIMITS.maxStyles) e.styles = s.stylesMax;
  if (form.categoryIds.length > MEDIA_LIMITS.maxCategories) e.categories = s.categoriesMax;
  else if (form.categoryIds.length === 0 && loaded.categoryIds.length > 0)
    e.categories = s.categoriesMin;
  if (form.regionIds.length > MEDIA_LIMITS.maxRegions) e.regions = s.regionsMax;
  else if (form.regionIds.length === 0 && loaded.regionIds.length > 0) e.regions = s.regionsMin;
  return e;
}

/** Chọn/bỏ một khu vực, giữ `primary` hợp lệ: khu vực đầu tiên tự thành chính; bỏ khu vực chính thì lấy khu vực còn lại đầu tiên. */
export function toggleRegion(form: ProfileForm, id: number): ProfileForm {
  const has = form.regionIds.includes(id);
  const regionIds = has ? form.regionIds.filter((x) => x !== id) : [...form.regionIds, id];
  const primary =
    form.primaryRegionId !== null && regionIds.includes(form.primaryRegionId)
      ? form.primaryRegionId
      : (regionIds[0] ?? null);
  return { ...form, regionIds, primaryRegionId: primary };
}

/** Chỉ gửi thể loại/khu vực khi đổi (tránh ghi lại và tránh lỗi "rỗng" khi thợ chưa từng chọn). */
export function toSave(form: ProfileForm, loaded: ProfileForm): PublicProfileSave {
  const regionsChanged =
    !sameSet(form.regionIds, loaded.regionIds) || form.primaryRegionId !== loaded.primaryRegionId;
  return {
    bio: form.bio,
    tagline: form.tagline,
    yearsExperience: form.years.trim() === '' ? null : Number(form.years),
    styleSlugs: form.styleSlugs,
    categoryIds: sameSet(form.categoryIds, loaded.categoryIds) ? null : form.categoryIds,
    regions:
      regionsChanged && form.regionIds.length > 0 && form.primaryRegionId !== null
        ? { ids: form.regionIds, primaryId: form.primaryRegionId }
        : null,
  };
}
