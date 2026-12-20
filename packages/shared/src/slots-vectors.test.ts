import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import vectorDoc from './slots-vectors.json';
import { type TimeRange, computeSlots } from './slots';
import { addDays, weekdayOf } from './time';

/**
 * P28-33 (docs/28 §4.4): vector chéo giữa computeSlots (BR-02) và availability_days của DB
 * (supabase/tests/database/36_slots_vectors.test.sql dùng cùng bộ vector, nhúng nguyên văn).
 */

type Vec = (typeof vectorDoc)['vectors'][number];
const TZ = vectorDoc.timeZone;
const TODAY = '2026-12-20';
const NOW = new Date('2026-12-20T05:00:00Z'); // 12:00 giờ VN

const utcMs = (offset: number, hhmm: string): number => {
  const [h, m] = hhmm.split(':').map(Number) as [number, number];
  const [y, mo, d] = addDays(TODAY, offset).split('-').map(Number) as [number, number, number];
  return Date.UTC(y, mo - 1, d, h, m) - 7 * 3_600_000; // Asia/Ho_Chi_Minh = UTC+7, không DST
};

const localHm = (iso: string): string =>
  new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(
    new Date(iso),
  );

function firstSlots(v: Vec): Record<string, string | null> {
  const maxOffset = Math.max(...Object.keys(v.expected).map(Number));
  const busy: TimeRange[] = v.bookings
    .filter((b) => b.state === 'live' || b.state === 'livePending') // hold/duyệt quá hạn = trống (BR-07, BR-81)
    .map((b) => ({ startsAt: new Date(utcMs(b.dayOffset, b.start)), endsAt: new Date(utcMs(b.dayOffset, b.end)) }));
  const slots = computeSlots({
    timeZone: TZ,
    rules: v.rules.map((r) => ({
      weekday: weekdayOf(addDays(TODAY, r.dayOffset)),
      startTime: r.start,
      endTime: r.end,
    })),
    timeOff: v.timeOff.map((t) => ({
      startsAt: new Date(utcMs(t.fromOffset, t.from)),
      endsAt: new Date(utcMs(t.toOffset, t.to)),
    })),
    busy,
    durationMin: vectorDoc.durationMin,
    bufferMin: v.bufferMin,
    minNoticeHours: v.minNoticeHours,
    now: NOW,
    fromDate: addDays(TODAY, 1),
    toDate: addDays(TODAY, maxOffset),
  });
  const out: Record<string, string | null> = {};
  for (const k of Object.keys(v.expected)) {
    const first = slots[addDays(TODAY, Number(k))]?.[0];
    out[k] = first ? localHm(first) : null;
  }
  return out;
}

describe('slots vectors (P28-33)', () => {
  for (const v of vectorDoc.vectors) {
    it(v.name, () => {
      const expected = Object.fromEntries(
        Object.entries(v.expected).map(([k, e]) => [k, (e as { first: string } | null)?.first ?? null]),
      );
      expect(firstSlots(v)).toEqual(expected);
    });
  }

  it('pgTAP 36_slots_vectors embeds exactly this JSON', () => {
    const sql = readFileSync(
      new URL('../../../supabase/tests/database/36_slots_vectors.test.sql', import.meta.url),
      'utf8',
    );
    const m = /\$vec\$([\s\S]*?)\$vec\$/.exec(sql);
    expect(m?.[1]).toBeDefined();
    expect(JSON.parse(m?.[1] ?? 'null')).toEqual(vectorDoc);
  });
});
