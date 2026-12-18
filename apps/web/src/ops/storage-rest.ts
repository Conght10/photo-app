import type { OpsStorage } from './types';

/** Supabase Storage REST bằng service_role (chỉ server). Không log URL/đường dẫn. */
export function createOpsStorage(opts: {
  url: string;
  serviceKey: string;
  fetch?: typeof fetch;
}): OpsStorage {
  const doFetch = opts.fetch ?? fetch;
  const base = `${opts.url.replace(/\/+$/, '')}/storage/v1`;
  const headers = {
    apikey: opts.serviceKey,
    Authorization: `Bearer ${opts.serviceKey}`,
    'Content-Type': 'application/json',
  };
  const encodePath = (p: string) => p.split('/').map(encodeURIComponent).join('/');

  return {
    async signedUrl(bucket, path, expiresInSeconds) {
      const res = await doFetch(
        `${base}/object/sign/${encodeURIComponent(bucket)}/${encodePath(path)}`,
        {
          method: 'POST',
          headers,
          body: JSON.stringify({ expiresIn: expiresInSeconds }),
          cache: 'no-store',
        },
      );
      if (!res.ok) return null;
      const body = (await res.json()) as { signedURL?: unknown };
      if (typeof body.signedURL !== 'string' || !body.signedURL.startsWith('/')) return null;
      return `${base}${body.signedURL}`;
    },
    async copy(srcBucket, srcPath, dstBucket, dstPath) {
      const res = await doFetch(`${base}/object/copy`, {
        method: 'POST',
        headers: { ...headers, 'x-upsert': 'true' },
        body: JSON.stringify({
          bucketId: srcBucket,
          sourceKey: srcPath,
          destinationBucket: dstBucket,
          destinationKey: dstPath,
        }),
        cache: 'no-store',
      });
      return res.ok;
    },
    async remove(bucket, paths) {
      if (paths.length === 0) return;
      await doFetch(`${base}/object/${encodeURIComponent(bucket)}`, {
        method: 'DELETE',
        headers,
        body: JSON.stringify({ prefixes: paths }),
        cache: 'no-store',
      });
    },
  };
}
