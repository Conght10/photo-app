/**
 * Gọi RPC Postgres qua PostgREST bằng fetch (không cần supabase-js; chạy được trên Cloudflare Workers).
 * Chỉ dùng ở server với service role — xem deps.ts.
 */
export type Rpc = (fn: string, args: Record<string, unknown>) => Promise<unknown>;

export class RpcError extends Error {
  constructor(readonly httpStatus: number) {
    super(`rpc failed with HTTP ${httpStatus}`);
    this.name = 'RpcError';
  }
}

export function createRpc(opts: { url: string; serviceKey: string; fetch?: typeof fetch }): Rpc {
  const doFetch = opts.fetch ?? fetch;
  const base = opts.url.replace(/\/+$/, '');
  return async (fn, args) => {
    const res = await doFetch(`${base}/rest/v1/rpc/${encodeURIComponent(fn)}`, {
      method: 'POST',
      headers: {
        apikey: opts.serviceKey,
        Authorization: `Bearer ${opts.serviceKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(args),
      cache: 'no-store',
    });
    // Không đưa nội dung lỗi của DB ra ngoài; chỉ mã HTTP để ghi log theo id request.
    if (!res.ok) throw new RpcError(res.status);
    return res.json();
  };
}
