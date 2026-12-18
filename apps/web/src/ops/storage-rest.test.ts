import { describe, expect, it, vi } from 'vitest';
import { createOpsStorage } from './storage-rest';

const mk = (res: Response) => {
  const f = vi.fn<typeof fetch>(async () => res);
  return {
    f,
    storage: createOpsStorage({ url: 'https://sb.example/', serviceKey: 'svc-key', fetch: f }),
  };
};

describe('createOpsStorage', () => {
  it('signs with the requested TTL and returns an absolute URL', async () => {
    const { f, storage } = mk(
      Response.json({ signedURL: '/object/sign/portfolio-incoming/a/b.webp?token=t' }),
    );
    expect(await storage.signedUrl('portfolio-incoming', 'a/b.webp', 300)).toBe(
      'https://sb.example/storage/v1/object/sign/portfolio-incoming/a/b.webp?token=t',
    );
    const [url, init] = f.mock.calls[0] ?? [];
    expect(String(url)).toBe(
      'https://sb.example/storage/v1/object/sign/portfolio-incoming/a/b.webp',
    );
    expect(JSON.parse(String(init?.body))).toEqual({ expiresIn: 300 });
  });

  it('returns null on failure or a malformed answer', async () => {
    expect(
      await mk(new Response('no', { status: 404 })).storage.signedUrl('b', 'p', 60),
    ).toBeNull();
    expect(
      await mk(Response.json({ signedURL: 'http://evil' })).storage.signedUrl('b', 'p', 60),
    ).toBeNull();
  });

  it('copies between buckets and reports success', async () => {
    const { f, storage } = mk(Response.json({}));
    expect(
      await storage.copy(
        'portfolio-incoming',
        'o/m/derived/w480.webp',
        'portfolio-public',
        'm/w480.webp',
      ),
    ).toBe(true);
    expect(JSON.parse(String(f.mock.calls[0]?.[1]?.body))).toEqual({
      bucketId: 'portfolio-incoming',
      sourceKey: 'o/m/derived/w480.webp',
      destinationBucket: 'portfolio-public',
      destinationKey: 'm/w480.webp',
    });
    expect(await mk(new Response('x', { status: 400 })).storage.copy('a', 'b', 'c', 'd')).toBe(
      false,
    );
  });

  it('remove with no paths makes no request', async () => {
    const { f, storage } = mk(Response.json({}));
    await storage.remove('portfolio-public', []);
    expect(f).not.toHaveBeenCalled();
  });
});
