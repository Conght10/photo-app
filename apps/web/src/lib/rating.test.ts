import { describe, expect, it } from 'vitest';
import { formatShootMonth, ratingView } from './rating';

describe('ratingView (BR-67, docs/20 §3.9)', () => {
  it('chưa có đánh giá → null', () => {
    expect(ratingView(undefined)).toBeNull();
    expect(ratingView({ count: 0 })).toBeNull();
  });
  it('dưới 3 đánh giá → chỉ số lượng, kể cả khi server lỡ gửi avg', () => {
    expect(ratingView({ count: 2 })).toEqual({ avg: null, count: 2 });
    expect(ratingView({ count: 2, avg: 5 })).toEqual({ avg: null, count: 2 });
  });
  it('từ 3 đánh giá → điểm dấu phẩy', () => {
    expect(ratingView({ count: 3, avg: 4.9 })).toEqual({ avg: '4,9', count: 3 });
    expect(ratingView({ count: 32, avg: 5 })).toEqual({ avg: '5,0', count: 32 });
  });
  it('đủ số lượng nhưng thiếu avg → không bịa điểm', () => {
    expect(ratingView({ count: 4 })).toEqual({ avg: null, count: 4 });
  });
});

describe('formatShootMonth', () => {
  it('đổi YYYY-MM sang MM/YYYY', () => {
    expect(formatShootMonth('2026-11')).toBe('11/2026');
    expect(formatShootMonth('x')).toBeNull();
    expect(formatShootMonth(undefined)).toBeNull();
  });
});
