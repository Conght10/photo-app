import { describe, expect, it, vi } from 'vitest';
import { getBookingIcs, icsUid } from './ics-service';
import type { Rpc } from './postgrest';
import type { PublicDeps } from './public-service';

const TOKEN = 'abcdefghijklmnopqrstuvwxyz012345';

function booking(status: string, extra: Record<string, unknown> = {}) {
  return {
    ok: true,
    booking: {
      status,
      packageName: 'Chân dung',
      startsAt: '2026-12-20T02:00:00Z',
      endsAt: '2026-12-20T04:00:00Z',
      location: 'Hồ Gươm',
      totalVnd: 1_500_000,
      depositVnd: 450_000,
      depositCode: 'SB7K2M9Q',
      photographer: { displayName: 'Nguyễn An', phone: '+84900000000' },
      payment: { bankBin: '970436', accountNo: '0123456789', accountName: 'NGUYEN AN' },
      ...extra,
    },
  };
}

function makeDeps(rpcResult: unknown, limited = false) {
  const rpc = vi.fn<Rpc>(async () => rpcResult);
  const limit = vi.fn(async () => !limited);
  const deps: PublicDeps = {
    rpc,
    storagePublicUrl: 'https://example.supabase.co/storage/v1/object/public',
    verifyCaptcha: async () => true,
    limit,
    now: () => new Date('2026-12-18T10:00:00Z'),
  };
  return { deps, rpc, limit };
}

describe('getBookingIcs (GET /api/public/bookings/:token/ics)', () => {
  it('returns an ics only for confirmed bookings, with no PII or bank data', async () => {
    const { deps } = makeDeps(booking('confirmed'));
    const r = await getBookingIcs(deps, TOKEN, '1.1.1.1');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.data).toContain('DTSTART:20261220T020000Z\r\n');
    expect(r.data).toContain('DTEND:20261220T040000Z\r\n');
    expect(r.data).toContain('Chân dung');
    for (const secret of [
      '0900000000',
      '84900000000',
      '0123456789',
      'NGUYEN AN',
      'SB7K2M9Q',
      TOKEN,
      'Hồ Gươm',
    ])
      expect(r.data).not.toContain(secret);
  });

  it('returns 404 for every non-confirmed status and for summary-only bookings', async () => {
    for (const status of [
      'awaiting_deposit',
      'pending_confirmation',
      'expired',
      'cancelled',
      'completed',
    ]) {
      const r = await getBookingIcs(makeDeps(booking(status)).deps, TOKEN, 'ip');
      expect(r).toEqual({ ok: false, code: 'NOT_FOUND' });
    }
    const summary = {
      ok: true,
      booking: {
        status: 'confirmed',
        packageName: 'x',
        startsAt: '2026-12-20T02:00:00Z',
        photographer: { displayName: 'a' },
      },
    };
    expect(await getBookingIcs(makeDeps(summary).deps, TOKEN, 'ip')).toEqual({
      ok: false,
      code: 'NOT_FOUND',
    });
  });

  it('uniform 404 for malformed or unknown tokens, 429 when rate limited', async () => {
    const m = makeDeps(booking('confirmed'));
    expect(await getBookingIcs(m.deps, 'short', 'ip')).toEqual({ ok: false, code: 'NOT_FOUND' });
    expect(m.rpc).not.toHaveBeenCalled();
    expect(
      await getBookingIcs(makeDeps({ ok: false, error: 'NOT_FOUND' }).deps, TOKEN, 'ip'),
    ).toEqual({
      ok: false,
      code: 'NOT_FOUND',
    });
    const l = makeDeps(booking('confirmed'), true);
    expect(await getBookingIcs(l.deps, TOKEN, 'ip')).toEqual({ ok: false, code: 'RATE_LIMITED' });
    expect(l.limit).toHaveBeenCalledWith('icsIp', 'ip');
    expect(l.rpc).not.toHaveBeenCalled();
  });

  it('derives a stable UID that does not contain the token', async () => {
    const a = await icsUid(TOKEN);
    expect(a).toBe(await icsUid(TOKEN));
    expect(a).not.toBe(await icsUid(TOKEN.replace('a', 'b')));
    expect(a).not.toContain(TOKEN);
    expect(a).toMatch(/^[0-9a-f]{32}@shotbook$/);
  });
});
