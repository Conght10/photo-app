import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as C from './constants';
import { computeTrustLevel, forcesApproval, trustProgress, type TrustInput } from './trust';

const clean: TrustInput = {
  completedCount: 0,
  distinctOwners: 0,
  accountDays: 100,
  hasPhone: true,
  noShowsInRestrictWindow: 0,
  expiredStreak: 0,
  blockingOwners: 0,
  restrictedByOperator: false,
  hasBlemishInCleanWindow: false,
};
const lvl = (o: Partial<TrustInput>) => computeTrustLevel({ ...clean, ...o });

describe('computeTrustLevel (BR-75..BR-77)', () => {
  it('new without completed sessions', () => expect(lvl({})).toBe('new'));
  it('returning after one completed session', () =>
    expect(lvl({ completedCount: 1, distinctOwners: 1 })).toBe('returning'));
  it('trusted needs 5 sessions with 3 photographers, 30 days, phone, clean 180 days', () => {
    const ok = { completedCount: 5, distinctOwners: 3, accountDays: 30 };
    expect(lvl(ok)).toBe('trusted');
    expect(lvl({ ...ok, distinctOwners: 2 })).toBe('returning');
    expect(lvl({ ...ok, completedCount: 4 })).toBe('returning');
    expect(lvl({ ...ok, accountDays: 29 })).toBe('returning');
    expect(lvl({ ...ok, hasPhone: false })).toBe('returning');
    expect(lvl({ ...ok, hasBlemishInCleanWindow: true })).toBe('returning');
  });
  it('restricted by any of: 2 no-shows, 3 expired in a row, 2 blocking photographers, operator action', () => {
    expect(lvl({ noShowsInRestrictWindow: 1 })).toBe('new');
    expect(lvl({ noShowsInRestrictWindow: 2 })).toBe('restricted');
    expect(lvl({ expiredStreak: 3 })).toBe('restricted');
    expect(lvl({ blockingOwners: 1 })).toBe('new');
    expect(lvl({ blockingOwners: 2 })).toBe('restricted');
    expect(lvl({ restrictedByOperator: true })).toBe('restricted');
  });
  it('restricted beats trusted and the returning-customer exception', () => {
    expect(lvl({ completedCount: 9, distinctOwners: 9, noShowsInRestrictWindow: 2 })).toBe(
      'restricted',
    );
    expect(lvl({ completedWithThisOwner: 1, restrictedByOperator: true })).toBe('restricted');
  });
  it('exception: customer returning for a photographer they already completed with', () => {
    expect(lvl({ completedWithThisOwner: 1 })).toBe('returning');
  });
});

describe('trustProgress / forcesApproval', () => {
  it('progress for new and returning only', () => {
    expect(trustProgress('new', { completed: 2, distinctOwners: 1, accountDays: 10 })).toEqual({
      completed: { have: 2, need: 5 },
      distinctOwners: { have: 1, need: 3 },
      accountDays: { have: 10, need: 30 },
    });
    expect(
      trustProgress('trusted', { completed: 9, distinctOwners: 9, accountDays: 90 }),
    ).toBeNull();
    expect(
      trustProgress('restricted', { completed: 0, distinctOwners: 0, accountDays: 90 }),
    ).toBeNull();
  });
  it('new and restricted always wait for photographer approval', () => {
    expect(forcesApproval('new')).toBe(true);
    expect(forcesApproval('restricted')).toBe(true);
    expect(forcesApproval('returning')).toBe(false);
    expect(forcesApproval('trusted')).toBe(false);
  });
});

describe('SQL/TS constants stay in sync (Q8)', () => {
  const sql = readFileSync(
    new URL('../../../supabase/migrations/20261219000013_customer_trust.sql', import.meta.url),
    'utf8',
  );
  const sqlParam = (name: string) => {
    const m = new RegExp(`when '${name}' then (\\d+)`).exec(sql);
    return m ? Number(m[1]) : null;
  };
  it.each([
    'TRUST_MIN_COMPLETED',
    'TRUST_MIN_DISTINCT_OWNERS',
    'TRUST_MIN_ACCOUNT_DAYS',
    'TRUST_CLEAN_DAYS',
    'RESTRICT_WINDOW_DAYS',
    'RESTRICT_MIN_NO_SHOW',
    'RESTRICT_MIN_EXPIRED_STREAK',
    'RESTRICT_MIN_BLOCKING_OWNERS',
    'TRUST_HOLD_LIMIT_NEW',
    'HOLD_LIMIT_PER_ACCOUNT',
    'APPROVAL_TTL_HOURS',
  ] as const)('%s matches internal_trust_param', (name) => {
    expect(sqlParam(name)).toBe(C[name]);
  });
});
