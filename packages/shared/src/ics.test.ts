import { describe, expect, it } from 'vitest';
import { buildIcs, escapeIcsText, foldIcsLine, formatIcsUtc } from './ics';

const base = {
  uid: 'abc123@shotbook',
  summary: 'Chụp chân dung với Nguyễn An',
  startsAt: new Date('2026-12-20T02:00:00Z'),
  endsAt: new Date('2026-12-20T04:00:00Z'),
  stamp: new Date('2026-12-18T10:00:00Z'),
};

describe('ics', () => {
  it('escapes backslash, semicolon, comma and newlines', () => {
    expect(escapeIcsText('a\\b;c,d\ne\r\nf')).toBe(String.raw`a\\b\;c\,d\ne\nf`);
    expect(escapeIcsText('x\u0000y\u0007z')).toBe('xyz');
  });

  it('formats UTC times without separators or milliseconds', () => {
    expect(formatIcsUtc(new Date('2026-12-20T02:05:09.123Z'))).toBe('20261220T020509Z');
    expect(() => formatIcsUtc(new Date('nope'))).toThrow();
  });

  it('folds lines at 75 octets without splitting multi-byte characters', () => {
    const folded = foldIcsLine('SUMMARY:' + 'ệ'.repeat(60));
    const lines = folded.split('\r\n');
    expect(lines.length).toBeGreaterThan(1);
    const enc = new TextEncoder();
    for (const l of lines) expect(enc.encode(l).length).toBeLessThanOrEqual(75);
    for (const l of lines.slice(1)) expect(l.startsWith(' ')).toBe(true);
    expect(lines.join('').replace(/ /g, '')).toBe('SUMMARY:' + 'ệ'.repeat(60));
    expect(foldIcsLine('SHORT')).toBe('SHORT');
  });

  it('builds a valid VCALENDAR with CRLF endings and UTC times', () => {
    const ics = buildIcs({
      ...base,
      description: 'Dòng 1\nDòng 2, ok',
      location: 'Hồ Gươm; Hà Nội',
    });
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(ics).not.toMatch(/[^\r]\n/);
    expect(ics).toContain('DTSTART:20261220T020000Z\r\n');
    expect(ics).toContain('DTEND:20261220T040000Z\r\n');
    expect(ics).toContain('UID:abc123@shotbook\r\n');
    expect(ics).toContain('DESCRIPTION:Dòng 1\\nDòng 2\\, ok\r\n');
    expect(ics).toContain('LOCATION:Hồ Gươm' + String.raw`\;` + ' Hà Nội\r\n');
  });

  it('keeps the UID stable and omits optional fields when absent', () => {
    const a = buildIcs(base);
    const b = buildIcs({ ...base, stamp: new Date('2027-01-01T00:00:00Z') });
    expect(a).toContain('UID:abc123@shotbook');
    expect(b).toContain('UID:abc123@shotbook');
    expect(a).not.toContain('DESCRIPTION');
    expect(a).not.toContain('LOCATION');
  });

  it('rejects an empty or reversed time range', () => {
    expect(() => buildIcs({ ...base, endsAt: base.startsAt })).toThrow(RangeError);
  });
});
