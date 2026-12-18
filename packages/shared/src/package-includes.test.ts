import { describe, expect, it } from 'vitest';
import {
  EMPTY_INCLUDES,
  cleanExtras,
  formatIncludesLines,
  isInclusionsComplete,
  parseCount,
  parseIncludes,
  validateIncludes,
  type PackageIncludes,
} from './package-includes';

const full: PackageIncludes = {
  categoryId: 1,
  photoCount: 30,
  locationCount: 1,
  deliveryDays: 7,
  extras: ['Tặng 1 ảnh in 20x30'],
};

describe('isInclusionsComplete (khớp cột sinh inclusions_complete)', () => {
  it('đủ thể loại + ba số', () => expect(isInclusionsComplete(full)).toBe(true));
  it('delivery_days = 0 vẫn tính là đã ghi', () =>
    expect(isInclusionsComplete({ ...full, deliveryDays: 0 })).toBe(true));
  it.each(['categoryId', 'photoCount', 'locationCount', 'deliveryDays'] as const)(
    'thiếu %s → chưa đủ',
    (key) => expect(isInclusionsComplete({ ...full, [key]: null })).toBe(false),
  );
  it('extras không ảnh hưởng', () =>
    expect(isInclusionsComplete({ ...full, extras: [] })).toBe(true));
  it('gói cũ (rỗng) chưa đủ', () => expect(isInclusionsComplete(EMPTY_INCLUDES)).toBe(false));
});

describe('validateIncludes (BR-42)', () => {
  it('hợp lệ → không lỗi; null được phép', () => {
    expect(validateIncludes(full)).toEqual([]);
    expect(validateIncludes(EMPTY_INCLUDES)).toEqual([]);
  });
  it('biên ảnh 1–300', () => {
    expect(validateIncludes({ ...full, photoCount: 0 })).toEqual(['PHOTO_COUNT']);
    expect(validateIncludes({ ...full, photoCount: 301 })).toEqual(['PHOTO_COUNT']);
    expect(validateIncludes({ ...full, photoCount: 1 })).toEqual([]);
    expect(validateIncludes({ ...full, photoCount: 300 })).toEqual([]);
  });
  it('biên địa điểm 1–5 và ngày 0–60', () => {
    expect(validateIncludes({ ...full, locationCount: 6 })).toEqual(['LOCATION_COUNT']);
    expect(validateIncludes({ ...full, deliveryDays: 61 })).toEqual(['DELIVERY_DAYS']);
    expect(validateIncludes({ ...full, deliveryDays: -1 })).toEqual(['DELIVERY_DAYS']);
    expect(validateIncludes({ ...full, deliveryDays: 0 })).toEqual([]);
  });
  it('không nhận số lẻ', () =>
    expect(validateIncludes({ ...full, photoCount: 10.5 })).toEqual(['PHOTO_COUNT']));
  it('extras: tối đa 8 mục × 60 ký tự', () => {
    expect(validateIncludes({ ...full, extras: Array(9).fill('a') })).toEqual(['EXTRAS_COUNT']);
    expect(validateIncludes({ ...full, extras: Array(8).fill('a') })).toEqual([]);
    expect(validateIncludes({ ...full, extras: ['a'.repeat(61)] })).toEqual(['EXTRAS_LENGTH']);
    expect(validateIncludes({ ...full, extras: ['a'.repeat(60)] })).toEqual([]);
  });
  it('extras: mục rỗng không tính', () =>
    expect(validateIncludes({ ...full, extras: Array(8).fill('a').concat(['  ']) })).toEqual([]));
  it('extras: chặn đường dẫn, SĐT, email', () => {
    expect(validateIncludes({ ...full, extras: ['xem www.abc.com'] })).toEqual(['EXTRAS_CONTACT']);
    expect(validateIncludes({ ...full, extras: ['gọi 0901 234 567'] })).toEqual(['EXTRAS_CONTACT']);
    expect(validateIncludes({ ...full, extras: ['a@b.vn'] })).toEqual(['EXTRAS_CONTACT']);
    expect(validateIncludes({ ...full, extras: ['In ảnh 20x30'] })).toEqual([]);
  });
});

describe('cleanExtras / parseCount', () => {
  it('cắt khoảng trắng, bỏ rỗng', () => expect(cleanExtras([' a ', '', '  '])).toEqual(['a']));
  it('parseCount: chỉ chữ số', () => {
    expect(parseCount(' 30 ')).toBe(30);
    expect(parseCount('')).toBeNull();
    expect(parseCount('3a')).toBeNull();
    expect(parseCount('-1')).toBeNull();
    expect(parseCount('1.5')).toBeNull();
  });
});

describe('formatIncludesLines ("Khách sẽ thấy")', () => {
  it('đủ dòng, thứ tự ổn định, kèm extras', () =>
    expect(formatIncludesLines(full)).toEqual([
      '30 ảnh đã chỉnh',
      '1 địa điểm',
      'Trả ảnh sau 7 ngày',
      'Tặng 1 ảnh in 20x30',
    ]));
  it('0 ngày = trong ngày', () =>
    expect(formatIncludesLines({ ...EMPTY_INCLUDES, deliveryDays: 0 })).toEqual(['Trả ảnh trong ngày']));
  it('bỏ mục chưa ghi; không bao giờ "0 ảnh"', () => {
    expect(formatIncludesLines(EMPTY_INCLUDES)).toEqual([]);
    expect(formatIncludesLines({ ...EMPTY_INCLUDES, locationCount: 2 })).toEqual(['2 địa điểm']);
  });
});

describe('parseIncludes (JSON từ public_get_profile)', () => {
  it('khoá thiếu = chưa ghi', () => expect(parseIncludes({})).toEqual(EMPTY_INCLUDES));
  it('đọc đủ', () =>
    expect(
      parseIncludes({ photoCount: 30, locationCount: 1, deliveryDays: 0, categoryId: 2, extras: ['x'] }),
    ).toEqual({ photoCount: 30, locationCount: 1, deliveryDays: 0, categoryId: 2, extras: ['x'] }));
  it('dữ liệu sai kiểu → bỏ', () => {
    expect(parseIncludes(null)).toEqual(EMPTY_INCLUDES);
    expect(parseIncludes([])).toEqual(EMPTY_INCLUDES);
    expect(parseIncludes({ photoCount: '30', extras: [1, 'ok'] })).toEqual({ ...EMPTY_INCLUDES, extras: ['ok'] });
  });
});
