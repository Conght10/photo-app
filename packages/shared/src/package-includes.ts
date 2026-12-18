/**
 * "Gói gồm gì" (docs/28 §2.5, F-T04): kiểm tra khoảng giá trị, độ đầy đủ và chữ hiển thị cho khách.
 * Khoảng của app hẹp hơn khoảng của DB (BR-42): DB cho ảnh 1–2000, địa điểm 1–10, ngày 0–180.
 * Logic thuần, không phụ thuộc React/Next/Expo.
 */

export const INCLUDES_LIMITS = {
  photoCount: { min: 1, max: 300 },
  locationCount: { min: 1, max: 5 },
  deliveryDays: { min: 0, max: 60 },
  extrasMaxItems: 8,
  extrasMaxLength: 60,
} as const;

/** Phần "gồm gì" của một gói; `null` = chưa ghi (gói cũ vẫn hợp lệ, BR-43). */
export type PackageIncludes = {
  categoryId: number | null;
  photoCount: number | null;
  locationCount: number | null;
  deliveryDays: number | null;
  extras: string[];
};

export const EMPTY_INCLUDES: PackageIncludes = {
  categoryId: null,
  photoCount: null,
  locationCount: null,
  deliveryDays: null,
  extras: [],
};

/** Khớp cột sinh `packages.inclusions_complete`: đủ thể loại + ba số. */
export function isInclusionsComplete(i: PackageIncludes): boolean {
  return (
    i.categoryId !== null &&
    i.photoCount !== null &&
    i.locationCount !== null &&
    i.deliveryDays !== null
  );
}

export type IncludesError =
  | 'PHOTO_COUNT'
  | 'LOCATION_COUNT'
  | 'DELIVERY_DAYS'
  | 'EXTRAS_COUNT'
  | 'EXTRAS_LENGTH'
  | 'EXTRAS_CONTACT';

const inRange = (v: number | null, r: { min: number; max: number }) =>
  v === null || (Number.isSafeInteger(v) && v >= r.min && v <= r.max);

// Cùng tinh thần trigger `packages_extras_check`: không đường dẫn, SĐT, email (kênh liên hệ ngoài app).
const CONTACT = /(https?:\/\/|www\.|\.(com|vn|net|me)\b)|\d[\d .-]{7,}\d|@/i;

/** Làm sạch `extras`: cắt khoảng trắng, bỏ mục rỗng. */
export function cleanExtras(extras: readonly string[]): string[] {
  return extras.map((e) => e.trim()).filter((e) => e.length > 0);
}

export function validateIncludes(i: PackageIncludes): IncludesError[] {
  const errors: IncludesError[] = [];
  if (!inRange(i.photoCount, INCLUDES_LIMITS.photoCount)) errors.push('PHOTO_COUNT');
  if (!inRange(i.locationCount, INCLUDES_LIMITS.locationCount)) errors.push('LOCATION_COUNT');
  if (!inRange(i.deliveryDays, INCLUDES_LIMITS.deliveryDays)) errors.push('DELIVERY_DAYS');
  const extras = cleanExtras(i.extras);
  if (extras.length > INCLUDES_LIMITS.extrasMaxItems) errors.push('EXTRAS_COUNT');
  if (extras.some((e) => e.length > INCLUDES_LIMITS.extrasMaxLength)) errors.push('EXTRAS_LENGTH');
  if (extras.some((e) => CONTACT.test(e))) errors.push('EXTRAS_CONTACT');
  return errors;
}

/** Số nguyên từ ô nhập (chỉ chữ số); rỗng hoặc sai → null. */
export function parseCount(raw: string): number | null {
  const t = raw.trim();
  return /^\d{1,5}$/.test(t) ? Number(t) : null;
}

/** Dòng "Gói gồm" cho khách (ADR-022): bỏ mục chưa ghi; `delivery_days = 0` → "trong ngày"; thứ tự ổn định. */
export function formatIncludesLines(i: PackageIncludes): string[] {
  const lines: string[] = [];
  if (i.photoCount !== null) lines.push(`${i.photoCount} ảnh đã chỉnh`);
  if (i.locationCount !== null) lines.push(`${i.locationCount} địa điểm`);
  if (i.deliveryDays !== null) {
    lines.push(i.deliveryDays === 0 ? 'Trả ảnh trong ngày' : `Trả ảnh sau ${i.deliveryDays} ngày`);
  }
  return [...lines, ...cleanExtras(i.extras)];
}

/** Đọc khoá `includes` của `public_get_profile` (khoá thiếu = chưa ghi). Không tin kiểu: dữ liệu từ ngoài. */
export function parseIncludes(raw: unknown): PackageIncludes {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return { ...EMPTY_INCLUDES };
  const o = raw as Record<string, unknown>;
  const int = (v: unknown) => (typeof v === 'number' && Number.isSafeInteger(v) ? v : null);
  return {
    categoryId: int(o.categoryId),
    photoCount: int(o.photoCount),
    locationCount: int(o.locationCount),
    deliveryDays: int(o.deliveryDays),
    extras: Array.isArray(o.extras)
      ? o.extras.filter((e): e is string => typeof e === 'string')
      : [],
  };
}
