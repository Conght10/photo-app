import { paidVnd, parseRpc, timeOffDays, toAvailabilityRule, toBookingEvent } from './mappers';

describe('mappers', () => {
  it('paidVnd adds deposit and balance, subtracts refunds', () => {
    expect(
      paidVnd([
        { kind: 'deposit', amount_vnd: 450_000 },
        { kind: 'balance', amount_vnd: 1_050_000 },
        { kind: 'refund', amount_vnd: 200_000 },
      ]),
    ).toBe(1_300_000);
  });

  it('parseRpc maps known error codes and falls back to VALIDATION', () => {
    expect(parseRpc({ ok: true, status: 'confirmed' })).toEqual({
      ok: true,
      value: { ok: true, status: 'confirmed' },
    });
    expect(parseRpc({ ok: false, error: 'REAUTH_REQUIRED' })).toEqual({
      ok: false,
      error: 'REAUTH_REQUIRED',
    });
    expect(parseRpc({ ok: false, error: 'SOMETHING_NEW' })).toEqual({
      ok: false,
      error: 'VALIDATION',
    });
    expect(parseRpc(null)).toEqual({ ok: false, error: 'VALIDATION' });
  });

  it('timeOffDays covers every local day touched, in the owner time zone', () => {
    // 2026-12-20 22:00 → 2026-12-22 08:00 giờ VN (UTC+7)
    const days = timeOffDays(
      [{ starts_at: '2026-12-20T15:00:00Z', ends_at: '2026-12-22T01:00:00Z' }],
      'Asia/Ho_Chi_Minh',
    );
    expect([...days]).toEqual(['2026-12-20', '2026-12-21', '2026-12-22']);
  });

  it('trims seconds from availability times and drops unknown events', () => {
    expect(
      toAvailabilityRule({ weekday: 1, start_time: '09:00:00', end_time: '18:00:00' }),
    ).toEqual({ weekday: 1, start: '09:00', end: '18:00' });
    expect(
      toBookingEvent({ id: 1, booking_id: 'b', created_at: 'x', event: 'no_show' }),
    ).toBeNull();
  });
});
