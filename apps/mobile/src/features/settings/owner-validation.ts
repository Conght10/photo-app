import {
  cleanExtras,
  isValidPackagePriceVnd,
  parseCount,
  validateIncludes,
  type IncludesError,
} from '@shotbook/shared';
import type { AvailabilityRule } from '@/data/types';
import { ownerSettingsStrings as s } from './owner-strings';

export type PackageFields = {
  name: string;
  price: string;
  duration: string;
  deposit: string;
  /** "Gói gồm" (tuỳ chọn, ô trống = chưa ghi). `categoryId` là id thể loại dạng chuỗi; `extras` mỗi dòng một mục. */
  categoryId?: string;
  photoCount?: string;
  locationCount?: string;
  deliveryDays?: string;
  extras?: string;
  /** "Mô tả cho khách" (tuỳ chọn, ≤ 500 ký tự) và công tắc "Đang nhận đặt" (thiếu = bật). */
  description?: string;
  active?: boolean;
  requiresApproval?: boolean;
};
export type PackageErrors = Partial<Record<keyof PackageFields, string>>;

const includesErrorField: Record<IncludesError, keyof PackageFields> = {
  PHOTO_COUNT: 'photoCount',
  LOCATION_COUNT: 'locationCount',
  DELIVERY_DAYS: 'deliveryDays',
  EXTRAS_COUNT: 'extras',
  EXTRAS_LENGTH: 'extras',
  EXTRAS_CONTACT: 'extras',
};
const includesErrorMessage: Record<IncludesError, string> = {
  PHOTO_COUNT: s.formPhotoCountError,
  LOCATION_COUNT: s.formLocationCountError,
  DELIVERY_DAYS: s.formDeliveryDaysError,
  EXTRAS_COUNT: s.formExtrasCountError,
  EXTRAS_LENGTH: s.formExtrasLengthError,
  EXTRAS_CONTACT: s.formExtrasContactError,
};
const integer = (value: string) => /^\d+$/.test(value.trim()) ? Number(value.trim()) : NaN;
export const DESCRIPTION_MAX = 500;

export function validatePackage(fields: PackageFields) {
  const errors: PackageErrors = {};
  const name = fields.name.trim();
  const priceVnd = integer(fields.price);
  const durationMin = integer(fields.duration);
  const depositPercent = integer(fields.deposit);
  if (name.length < 1 || name.length > 80) errors.name = s.formNameError;
  // Giá 0 ₫ bị chặn (cùng quy tắc với bước thiết lập 2 — isValidPackagePriceVnd).
  if (!isValidPackagePriceVnd(priceVnd)) errors.price = s.formPriceError;
  if (!Number.isSafeInteger(durationMin) || durationMin < 15 || durationMin > 960) errors.duration = s.formDurationError;
  if (!Number.isSafeInteger(depositPercent) || depositPercent < 0 || depositPercent > 100) errors.deposit = s.formDepositError;
  // "Gồm gì": ô không điền = null. Ô điền sai định dạng (không phải số nguyên) cũng báo lỗi ở đúng ô.
  const optionalCount = (raw: string | undefined, field: keyof PackageFields) => {
    if (raw === undefined || raw.trim() === '') return null;
    const n = parseCount(raw);
    if (n === null) errors[field] = field === 'photoCount' ? s.formPhotoCountError : field === 'locationCount' ? s.formLocationCountError : s.formDeliveryDaysError;
    return n;
  };
  const photoCount = optionalCount(fields.photoCount, 'photoCount');
  const locationCount = optionalCount(fields.locationCount, 'locationCount');
  const deliveryDays = optionalCount(fields.deliveryDays, 'deliveryDays');
  const categoryRaw = fields.categoryId?.trim() ?? '';
  const categoryId = /^\d+$/.test(categoryRaw) ? Number(categoryRaw) : null;
  const extras = cleanExtras((fields.extras ?? '').split('\n'));
  const includes = { categoryId, photoCount, locationCount, deliveryDays, extras };
  for (const code of validateIncludes(includes)) {
    const field = includesErrorField[code];
    errors[field] ??= includesErrorMessage[code];
  }
  const description = (fields.description ?? '').trim();
  if (description.length > DESCRIPTION_MAX) errors.description = s.formDescriptionError;
  return Object.keys(errors).length
    ? { ok: false as const, errors }
    : {
        ok: true as const,
        value: {
          name,
          priceVnd,
          durationMin,
          depositPercent,
          includes,
          description,
          active: fields.active ?? true,
          requiresApproval: depositPercent > 0 && (fields.requiresApproval ?? false),
        },
      };
}

const toMinutes = (time: string) => {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return null;
  const parts = time.split(':').map(Number);
  const hour = parts[0];
  const minute = parts[1];
  return hour === undefined || minute === undefined ? null : hour * 60 + minute;
};

export function validateAvailability(rules: AvailabilityRule[]) {
  for (const rule of rules) {
    const start = toMinutes(rule.start);
    const end = toMinutes(rule.end);
    if (start === null || end === null) return s.invalidTime;
    if (end <= start) return s.endBeforeStart;
  }
  for (let weekday = 0; weekday < 7; weekday += 1) {
    const sorted = rules.filter((r) => r.weekday === weekday).sort((a, b) => a.start.localeCompare(b.start));
    for (let i = 1; i < sorted.length; i += 1) {
      const current = sorted[i];
      const previous = sorted[i - 1];
      if (current && previous && current.start < previous.end) return s.overlap;
    }
  }
  return null;
}
