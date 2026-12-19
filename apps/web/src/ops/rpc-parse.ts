import type { z } from 'zod';
import { isRpcOk, opsFail, opsOk, rpcFailure, type OpsResult } from './result';

/** RPC `{ ok:false, error }` → mã lỗi ổn định; `{ ok:true, … }` → kiểm bằng zod, sai dạng → INTERNAL. */
export function parseRpc<T>(schema: z.ZodType<T>, raw: unknown): OpsResult<T> {
  if (!isRpcOk(raw)) return rpcFailure(raw);
  const r = schema.safeParse(raw);
  return r.success ? opsOk(r.data) : opsFail('INTERNAL');
}
