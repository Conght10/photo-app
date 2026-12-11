import { describe, expect, it } from 'vitest';
import { dispatch, type DispatchDeps } from './dispatch.ts';

const ID = '6f1c2d3e-4b5a-4c7d-8e9f-0a1b2c3d4e5f';
type Call = { url: string; body: unknown; headers: Record<string, string> };

function harness(claimed: unknown[], expo: (msgs: { to: string }[]) => Response) {
  const calls: Call[] = [];
  let claims = 0;
  const fake = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    const body = init?.body ? JSON.parse(String(init.body)) : null;
    calls.push({ url, body, headers: (init?.headers ?? {}) as Record<string, string> });
    if (url.endsWith('/rpc/system_claim_notifications'))
      return Response.json(claims++ === 0 ? claimed : []);
    if (url.endsWith('/rpc/system_complete_notifications')) return Response.json(1);
    return expo(body as { to: string }[]);
  }) as typeof fetch;
  const deps: DispatchDeps = {
    fetch: fake,
    supabaseUrl: 'http://db',
    serviceKey: 'service',
    expoUrl: 'http://expo/send',
    expoAccessToken: 'expo-token',
  };
  const complete = () => calls.find((c) => c.url.endsWith('system_complete_notifications'))?.body;
  const expoCalls = () => calls.filter((c) => c.url === 'http://expo/send');
  return { deps, complete, expoCalls };
}

const row = (id: number, tokens: string[], extra: Record<string, unknown> = {}) => ({
  id,
  kind: 'claimed_paid',
  payload: { bookingId: ID, depositVnd: 300000, depositCode: 'SB7K2M9Q' },
  timeZone: 'Asia/Ho_Chi_Minh',
  tokens,
  ...extra,
});

describe('notify dispatch', () => {
  it('sends one message per device with PII-free content and marks delivered', async () => {
    const h = harness([row(1, ['ExponentPushToken[a]', 'ExponentPushToken[b]'])], (msgs) =>
      Response.json({ data: msgs.map(() => ({ status: 'ok' })) }),
    );
    expect(await dispatch(h.deps)).toEqual({ processed: 1 });
    const sent = h.expoCalls()[0];
    expect(sent?.headers.Authorization).toBe('Bearer expo-token');
    expect(sent?.body).toEqual([
      expect.objectContaining({ to: 'ExponentPushToken[a]', title: 'Khách báo đã chuyển cọc' }),
      expect.objectContaining({
        to: 'ExponentPushToken[b]',
        data: { kind: 'claimed_paid', bookingId: ID },
      }),
    ]);
    expect(h.complete()).toEqual({ p_results: [{ id: 1, ok: true }], p_invalid_tokens: [] });
  });

  it('reports dead tokens and keeps the row ok if another device got it', async () => {
    const h = harness([row(1, ['ExponentPushToken[dead]', 'ExponentPushToken[live]'])], () =>
      Response.json({
        data: [{ status: 'error', details: { error: 'DeviceNotRegistered' } }, { status: 'ok' }],
      }),
    );
    await dispatch(h.deps);
    expect(h.complete()).toEqual({
      p_results: [{ id: 1, ok: true }],
      p_invalid_tokens: ['ExponentPushToken[dead]'],
    });
  });

  it('no device / bad payload are final; Expo outage is retryable', async () => {
    const h = harness(
      [
        row(1, []),
        row(2, ['ExponentPushToken[a]'], { payload: { bookingId: 'x' } }),
        row(3, ['ExponentPushToken[c]']),
      ],
      () => new Response('down', { status: 503 }),
    );
    await dispatch(h.deps);
    expect(h.complete()).toEqual({
      p_results: [
        { id: 1, ok: false, error: 'NO_DEVICE' },
        { id: 2, ok: false, error: 'BAD_PAYLOAD' },
        { id: 3, ok: false, error: 'HTTP_503' },
      ],
      p_invalid_tokens: [],
    });
  });

  it('splits more than 100 messages into Expo batches', async () => {
    const tokens = Array.from({ length: 150 }, (_, i) => `ExponentPushToken[t${i}]`);
    const h = harness([row(1, tokens)], (msgs) =>
      Response.json({ data: msgs.map(() => ({ status: 'ok' })) }),
    );
    await dispatch(h.deps);
    expect(h.expoCalls().map((c) => (c.body as unknown[]).length)).toEqual([100, 50]);
  });

  it('does nothing when the queue is empty', async () => {
    const h = harness([], () => Response.json({ data: [] }));
    expect(await dispatch(h.deps)).toEqual({ processed: 0 });
    expect(h.expoCalls()).toHaveLength(0);
    expect(h.complete()).toBeUndefined();
  });
});
