import { remainingMinutes } from './hold-time';

describe('remainingMinutes (server clock, docs/25 K5 #1)', () => {
  const hold = '2026-12-19T09:00:00.000Z';
  it('counts from serverNow, not from the device clock', () => {
    // Server nói 08:00; máy khách lệch (Date.now() khác hẳn) nhưng chỉ dùng hiệu số từ lúc tải.
    const fetchedAt = 1_000_000;
    expect(remainingMinutes(hold, '2026-12-19T08:00:00.000Z', fetchedAt, fetchedAt)).toBe(60);
    expect(
      remainingMinutes(hold, '2026-12-19T08:00:00.000Z', fetchedAt, fetchedAt + 30 * 60_000),
    ).toBe(30);
  });
  it('never goes negative', () => {
    expect(remainingMinutes(hold, '2026-12-19T10:00:00.000Z', 0, 0)).toBe(0);
  });
});
