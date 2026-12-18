import { describe, expect, it } from 'vitest';
import { slugChangeAvailableAt, slugCooldownDaysLeft } from './slug-change';

const now = Date.parse('2026-12-18T00:00:00.000Z');

describe('slug change cooldown (BF-12)', () => {
  it('is free when never changed or after 30 days', () => {
    expect(slugChangeAvailableAt(null, now)).toBeNull();
    expect(slugChangeAvailableAt('2026-11-18T00:00:00.000Z', now)).toBeNull();
    expect(slugCooldownDaysLeft('2026-11-01T00:00:00.000Z', now)).toBe(0);
  });

  it('waits until 30 days after the last change', () => {
    expect(slugChangeAvailableAt('2026-12-10T00:00:00.000Z', now)?.toISOString()).toBe(
      '2027-01-09T00:00:00.000Z',
    );
    expect(slugCooldownDaysLeft('2026-12-10T00:00:00.000Z', now)).toBe(22);
    expect(slugCooldownDaysLeft('2026-12-17T23:00:00.000Z', now)).toBe(30);
  });
});
