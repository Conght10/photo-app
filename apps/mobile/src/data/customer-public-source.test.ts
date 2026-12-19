import { NETWORK } from './customer-mappers';
import { createPublicSource } from './customer-public-source';

const PKG = '22222222-2222-4222-8222-222222222222';
const q = { slug: 'minh-anh', packageId: PKG, from: '2026-12-21', to: '2026-12-21' } as const;

function setup(session: boolean) {
  const rpcCalls: string[] = [];
  const urls: string[] = [];
  const src = createPublicSource({
    hasSession: async () => session,
    rpc: {
      now: () => new Date('2026-12-19T03:00:00.000Z'),
      mediaUrl: (p) => p,
      rpc: async (fn) => {
        rpcCalls.push(fn);
        return NETWORK;
      },
    },
    web: {
      baseUrl: 'https://x.test',
      fetch: async (url) => {
        urls.push(url);
        return { status: 404, json: async () => ({ error: { code: 'NOT_FOUND' } }) };
      },
    },
    isSelf: async () => true,
  });
  return { src, rpcCalls, urls };
}

describe('createPublicSource session switch', () => {
  it('signed in → RPC path only', async () => {
    const { src, rpcCalls, urls } = setup(true);
    await src.getPhotographerPage('minh-anh');
    await src.getSlots(q);
    expect(rpcCalls).toEqual(['customer_get_photographer_page', 'customer_get_slots_data']);
    expect(urls).toEqual([]);
  });

  it('no session → web API path only', async () => {
    const { src, rpcCalls, urls } = setup(false);
    expect(await src.getPhotographerPage('minh-anh')).toEqual({ ok: false, error: 'NOT_FOUND' });
    await src.getSlots(q);
    expect(rpcCalls).toEqual([]);
    expect(urls[0]).toBe('https://x.test/api/public/profile/minh-anh');
    expect(urls[1]).toContain('https://x.test/api/public/slots?slug=minh-anh');
  });

  it('decides per call as the session changes', async () => {
    let session = false;
    const rpcCalls: string[] = [];
    const urls: string[] = [];
    const src = createPublicSource({
      hasSession: async () => session,
      rpc: {
        now: () => new Date(),
        mediaUrl: (p) => p,
        rpc: async (fn) => (rpcCalls.push(fn), NETWORK),
      },
      web: {
        baseUrl: 'https://x.test',
        fetch: async (u) => (urls.push(u), { status: 404, json: async () => ({}) }),
      },
      isSelf: async () => false,
    });
    await src.getPhotographerPage('minh-anh');
    session = true;
    await src.getPhotographerPage('minh-anh');
    expect(urls).toHaveLength(1);
    expect(rpcCalls).toHaveLength(1);
  });
});
