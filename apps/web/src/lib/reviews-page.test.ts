import { describe, expect, it, vi } from 'vitest';
import { fetchReviewsPage } from './reviews-page';

const review = { rating: 5, authorDisplay: 'Lan P.' };

describe('fetchReviewsPage (W1 "Xem thêm")', () => {
  it('gọi route công khai với cursor và parse trang kế', async () => {
    const f = vi.fn(async () => ({ ok: true, json: async () => ({ items: [review], nextCursor: 20, summary: null }) }));
    const r = await fetchReviewsPage(f, 'nguyen-an', 10);
    expect(f).toHaveBeenCalledWith('/api/public/profile/nguyen-an/reviews?cursor=10');
    expect(r).toEqual({ items: [review], nextCursor: 20 });
  });
  it('hết trang: nextCursor null', async () => {
    const f = vi.fn(async () => ({ ok: true, json: async () => ({ items: [], nextCursor: null }) }));
    expect((await fetchReviewsPage(f, 'a', 0))?.nextCursor).toBeNull();
  });
  it('HTTP lỗi, JSON sai định dạng hoặc mạng đứt → null', async () => {
    expect(await fetchReviewsPage(async () => ({ ok: false, json: async () => ({}) }), 'a', 0)).toBeNull();
    expect(await fetchReviewsPage(async () => ({ ok: true, json: async () => ({ items: 1 }) }), 'a', 0)).toBeNull();
    expect(await fetchReviewsPage(async () => { throw new Error('net'); }, 'a', 0)).toBeNull();
  });
});
