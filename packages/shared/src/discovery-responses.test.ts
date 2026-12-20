import { describe, expect, it } from 'vitest';
import {
  discoveryBusyBatchResultSchema,
  discoveryHomeResultSchema,
  discoverySearchQuerySchema,
  discoverySearchResultSchema,
  ownerDiscoveryStatusSchema,
  ownerSetDiscoveryResultSchema,
} from './index';

describe('discovery response schemas', () => {
  it('search result accepts stripped card keys and a cursor', () => {
    const r = discoverySearchResultSchema.parse({
      ok: true,
      items: [{ slug: 'a', displayName: 'A', cover: { mediaId: '6f1c2d3e-4b5a-4c7d-8e9f-0a1b2c3d4e5f' }, rating: { count: 3, avg: 4.7 } }],
      hasMore: true,
      nextCursor: { d: '2026-12-20', h: 'x', o: 'y', s: '2026-12-20', n: 1, k: 'soonest' },
      rankingVersion: 'a6-v1',
      totalCount: 2,
      totalCapped: false,
    });
    expect(r.items[0]?.tagline).toBeUndefined();
    expect(discoverySearchResultSchema.safeParse({ ok: true, items: [], hasMore: false }).success).toBe(false);
  });

  it('home and busy batch', () => {
    expect(discoveryHomeResultSchema.parse({ ok: true, groups: [{ kind: 'weekend', items: [] }], rankingVersion: 'a6-v1' }).groups).toHaveLength(1);
    expect(
      discoveryBusyBatchResultSchema.parse({
        ok: true,
        items: [{ slug: 'a', timeZone: 'Asia/Ho_Chi_Minh', bufferMin: 0, minNoticeHours: 0, rules: [], timeOff: [], busy: [] }],
      }).items,
    ).toHaveLength(1);
  });

  it('owner status and set result', () => {
    const codes = ['PROFILE_ACTIVE', 'COVER_APPROVED', 'SAMPLES_MIN', 'PACKAGE_ACTIVE', 'REGION_SET', 'CATEGORY_SET', 'BANK_SET', 'VERIFIED', 'NOT_RESTRICTED', 'TERMS_ACCEPTED'];
    expect(
      ownerDiscoveryStatusSchema.parse({
        ok: true, enabled: true, isListed: false, state: 'paused', blockedReasons: ['BANK_SET'],
        checklist: codes.map((code) => ({ code, ok: code !== 'BANK_SET' })),
        completeness: { done: 7, total: 8 }, approvedSamples: 8, needed: { samples: 6 },
      }).state,
    ).toBe('paused');
    expect(ownerSetDiscoveryResultSchema.safeParse({ ok: true, isListed: true, state: 'live', blockedReasons: [] }).success).toBe(true);
    expect(ownerSetDiscoveryResultSchema.safeParse({ ok: true, isListed: true, state: 'suspended', blockedReasons: [] }).success).toBe(false);
  });

  it('search query needs q or region, validates budget and category count', () => {
    expect(discoverySearchQuerySchema.safeParse({}).success).toBe(false);
    expect(discoverySearchQuerySchema.safeParse({ region: '1' }).success).toBe(true);
    expect(discoverySearchQuerySchema.safeParse({ region: '1', min: 5, max: 1 }).success).toBe(false);
    expect(discoverySearchQuerySchema.parse({ q: 'an' }).limit).toBe(12);
  });
});
