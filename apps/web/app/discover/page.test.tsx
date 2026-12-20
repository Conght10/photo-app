import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND');
  },
}));
const rpc = vi.fn(async (fn: string) =>
  fn === 'public_list_catalog'
    ? { ok: true, regions: [], categories: [] }
    : { ok: true, groups: [], rankingVersion: 'a6-v1' },
);
vi.mock('../../src/server/deps', () => ({
  publicDeps: () => ({ rpc, storagePublicUrl: 'https://x.test/storage/v1/object/public', limit: async () => true, now: () => new Date() }),
}));

import DiscoverPage from './page';

afterEach(() => {
  vi.unstubAllEnvs();
  rpc.mockClear();
});

describe('/discover sau cờ PUBLIC_DISCOVERY_ENABLED', () => {
  it('cờ tắt → 404 và không gọi RPC', async () => {
    vi.stubEnv('PUBLIC_DISCOVERY_ENABLED', 'false');
    await expect(DiscoverPage({ searchParams: Promise.resolve({}) })).rejects.toThrow('NEXT_NOT_FOUND');
    expect(rpc).not.toHaveBeenCalled();
  });
  it('cờ bật → dựng trang qua service gộp (catalog + home)', async () => {
    vi.stubEnv('PUBLIC_DISCOVERY_ENABLED', 'true');
    const el = await DiscoverPage({ searchParams: Promise.resolve({}) });
    expect(el).toBeTruthy();
    expect(rpc.mock.calls.map((c) => c[0])).toEqual(['public_list_catalog', 'public_discover_home']);
  });
});
