import { describe, expect, it } from 'vitest';
import { type SlotInput, computeSlots } from './slots';

const VN = 'Asia/Ho_Chi_Minh';
const d = (iso: string) => new Date(iso);

/** 2026-12-21 là Thứ Hai. Giờ VN = UTC+7. */
function base(overrides: Partial<SlotInput> = {}): SlotInput {
  return {
    timeZone: VN,
    rules: [{ weekday: 1, startTime: '09:00', endTime: '12:00' }],
    timeOff: [],
    busy: [],
    durationMin: 60,
    bufferMin: 0,
    minNoticeHours: 0,
    now: d('2026-12-01T00:00:00Z'),
    fromDate: '2026-12-21',
    toDate: '2026-12-21',
    ...overrides,
  };
}

// 09:00, 09:30, 10:00, 10:30, 11:00 giờ VN
const ALL_MONDAY = [
  '2026-12-21T02:00:00.000Z',
  '2026-12-21T02:30:00.000Z',
  '2026-12-21T03:00:00.000Z',
  '2026-12-21T03:30:00.000Z',
  '2026-12-21T04:00:00.000Z',
];

describe('computeSlots (BR-02)', () => {
  it('generates slots fully inside the availability window', () => {
    expect(computeSlots(base())['2026-12-21']).toEqual(ALL_MONDAY);
  });

  it('returns an entry (possibly empty) for every day in range', () => {
    const r = computeSlots(base({ fromDate: '2026-12-20', toDate: '2026-12-22' }));
    expect(Object.keys(r)).toEqual(['2026-12-20', '2026-12-21', '2026-12-22']);
    expect(r['2026-12-20']).toEqual([]);
    expect(r['2026-12-22']).toEqual([]);
  });

  it('excludes slots overlapping a busy booking', () => {
    const r = computeSlots(
      base({ busy: [{ startsAt: d('2026-12-21T03:00:00Z'), endsAt: d('2026-12-21T04:00:00Z') }] }),
    );
    // bận 10:00–11:00 → còn 09:00 và 11:00 (09:30 kết thúc 10:30 bị chồng)
    expect(r['2026-12-21']).toEqual(['2026-12-21T02:00:00.000Z', '2026-12-21T04:00:00.000Z']);
  });

  it('allows back-to-back bookings when buffer is 0 (half-open ranges)', () => {
    const r = computeSlots(
      base({ busy: [{ startsAt: d('2026-12-21T02:00:00Z'), endsAt: d('2026-12-21T03:00:00Z') }] }),
    );
    expect(r['2026-12-21']?.[0]).toBe('2026-12-21T03:00:00.000Z');
  });

  it('applies buffer on both sides of busy bookings', () => {
    const r = computeSlots(
      base({
        bufferMin: 30,
        busy: [{ startsAt: d('2026-12-21T03:00:00Z'), endsAt: d('2026-12-21T04:00:00Z') }],
      }),
    );
    // bận 10:00–11:00, đệm 30' → chặn 09:30–11:30 → không còn slot 1 giờ nào trong 09–12
    expect(r['2026-12-21']).toEqual([]);
  });

  it('excludes time off', () => {
    const r = computeSlots(
      base({
        timeOff: [{ startsAt: d('2026-12-20T17:00:00Z'), endsAt: d('2026-12-21T17:00:00Z') }],
      }),
    );
    expect(r['2026-12-21']).toEqual([]);
  });

  it('respects minimum notice', () => {
    const r = computeSlots(base({ now: d('2026-12-20T03:00:00Z'), minNoticeHours: 24 }));
    // sớm nhất 2026-12-21T03:00Z (10:00 VN)
    expect(r['2026-12-21']).toEqual(ALL_MONDAY.slice(2));
  });

  it('does not offer slots beyond 180 days ahead', () => {
    const r = computeSlots(base({ now: d('2026-06-24T00:00:00Z') }));
    // 2026-12-21T02:00Z là 180 ngày + 2 giờ sau now → bị loại hết
    expect(r['2026-12-21']).toEqual([]);
  });

  it('returns nothing when the package is longer than the window', () => {
    expect(computeSlots(base({ durationMin: 240 }))['2026-12-21']).toEqual([]);
  });

  it('merges overlapping rules without duplicates', () => {
    const r = computeSlots(
      base({
        rules: [
          { weekday: 1, startTime: '09:00', endTime: '11:00' },
          { weekday: 1, startTime: '10:00', endTime: '12:00' },
        ],
      }),
    );
    expect(r['2026-12-21']).toEqual(ALL_MONDAY);
  });

  it('uses the local weekday even when the UTC date differs', () => {
    // 06:00 VN Thứ Hai = 23:00 UTC Chủ nhật
    const r = computeSlots(base({ rules: [{ weekday: 1, startTime: '06:00', endTime: '07:00' }] }));
    expect(r['2026-12-21']).toEqual(['2026-12-20T23:00:00.000Z']);
  });

  it('validates input', () => {
    expect(() => computeSlots(base({ durationMin: 10 }))).toThrow();
    expect(() => computeSlots(base({ fromDate: '2026-12-22', toDate: '2026-12-21' }))).toThrow();
    expect(() => computeSlots(base({ fromDate: '2026-12-01', toDate: '2027-01-01' }))).toThrow();
  });
});
