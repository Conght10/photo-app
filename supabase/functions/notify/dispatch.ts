// Lõi gửi push (không phụ thuộc Deno để dễ kiểm thử): lấy lô từ outbox → soạn nội dung không PII →
// gửi Expo Push (≤100 tin/lần) → ghi kết quả. Không log nội dung, token hay payload.
import { buildPushContent } from '../../../packages/shared/src/push.ts';

export type DispatchDeps = {
  fetch: typeof fetch;
  supabaseUrl: string;
  serviceKey: string;
  expoUrl: string;
  expoAccessToken: string;
};

type Claimed = {
  id: number;
  kind: string;
  audience?: 'owner' | 'customer';
  payload: unknown;
  timeZone: string;
  tokens: string[];
};

type Ticket = { status: 'ok' | 'error'; details?: { error?: string } };
type Result = { id: number; ok: boolean; error?: string };

const EXPO_BATCH = 100;
const MAX_ROUNDS = 5;

async function rpc<T>(deps: DispatchDeps, fn: string, args: Record<string, unknown>): Promise<T> {
  const res = await deps.fetch(`${deps.supabaseUrl}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: {
      apikey: deps.serviceKey,
      Authorization: `Bearer ${deps.serviceKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(args),
  });
  if (!res.ok) throw new Error(`RPC_${fn}_${res.status}`);
  return (await res.json()) as T;
}

type Message = { to: string; title: string; body: string; data: unknown; sound: 'default' };

/** Gửi một lô ≤100 tin; trả ticket theo đúng thứ tự, hoặc lỗi cả lô (vd. HTTP_503). */
async function sendBatch(deps: DispatchDeps, messages: Message[]): Promise<Ticket[] | string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  if (deps.expoAccessToken) headers.Authorization = `Bearer ${deps.expoAccessToken}`;
  try {
    const res = await deps.fetch(deps.expoUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify(messages),
    });
    if (!res.ok) return `HTTP_${res.status}`;
    const body = (await res.json()) as { data?: Ticket[] };
    return Array.isArray(body.data) && body.data.length === messages.length
      ? body.data
      : 'BAD_RESPONSE';
  } catch {
    return 'NETWORK';
  }
}

/** Một vòng: trả số tin đã xử lý (0 = hàng đợi trống). */
async function round(deps: DispatchDeps): Promise<number> {
  const claimed = await rpc<Claimed[]>(deps, 'system_claim_notifications', {
    p_limit: EXPO_BATCH,
  });
  if (claimed.length === 0) return 0;

  const results = new Map<number, Result>();
  const outgoing: { rowId: number; msg: Message }[] = [];
  for (const row of claimed) {
    const content = buildPushContent(row.kind, row.payload, row.timeZone, row.audience ?? 'owner');
    if (!content) results.set(row.id, { id: row.id, ok: false, error: 'BAD_PAYLOAD' });
    else if (row.tokens.length === 0)
      results.set(row.id, { id: row.id, ok: false, error: 'NO_DEVICE' });
    else
      for (const to of row.tokens)
        outgoing.push({ rowId: row.id, msg: { to, ...content, sound: 'default' } });
  }

  // Một tin outbox thành công nếu ít nhất một thiết bị nhận; lỗi khác giữ để thử lại.
  const delivered = new Set<number>();
  const lastError = new Map<number, string>();
  const invalidTokens: string[] = [];
  for (let i = 0; i < outgoing.length; i += EXPO_BATCH) {
    const chunk = outgoing.slice(i, i + EXPO_BATCH);
    const tickets = await sendBatch(
      deps,
      chunk.map((c) => c.msg),
    );
    chunk.forEach((c, j) => {
      if (typeof tickets === 'string') {
        lastError.set(c.rowId, tickets);
        return;
      }
      const t = tickets[j];
      if (t?.status === 'ok') delivered.add(c.rowId);
      else {
        const code = t?.details?.error ?? 'UNKNOWN';
        if (code === 'DeviceNotRegistered') invalidTokens.push(c.msg.to);
        lastError.set(c.rowId, code);
      }
    });
  }

  for (const row of claimed) {
    if (results.has(row.id)) continue;
    results.set(
      row.id,
      delivered.has(row.id)
        ? { id: row.id, ok: true }
        : { id: row.id, ok: false, error: lastError.get(row.id) ?? 'UNKNOWN' },
    );
  }
  await rpc<number>(deps, 'system_complete_notifications', {
    p_results: [...results.values()],
    p_invalid_tokens: invalidTokens,
  });
  return claimed.length;
}

export async function dispatch(deps: DispatchDeps): Promise<{ processed: number }> {
  let processed = 0;
  for (let i = 0; i < MAX_ROUNDS; i++) {
    const n = await round(deps);
    processed += n;
    if (n < EXPO_BATCH) break;
  }
  return { processed };
}
