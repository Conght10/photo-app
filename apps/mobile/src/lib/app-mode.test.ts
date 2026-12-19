import { decideEntry, destinationFor, isAppMode, signedOutHref } from './app-mode';

const base = { flag: true, mode: null, signedIn: false, hasOwnerProfile: null } as const;

describe('decideEntry (docs/25 §1.3)', () => {
  it('flag off → legacy flow regardless of anything else', () => {
    for (const mode of [null, 'customer', 'owner'] as const) {
      for (const signedIn of [false, true]) {
        expect(decideEntry({ ...base, flag: false, mode, signedIn })).toEqual({ kind: 'legacy' });
      }
    }
  });

  it('first launch, signed out → K0', () => {
    expect(decideEntry(base)).toEqual({ kind: 'redirect', href: '/welcome' });
  });

  it('customer mode → Khám phá (no sign-in needed)', () => {
    expect(decideEntry({ ...base, mode: 'customer' })).toEqual({
      kind: 'redirect',
      href: '/discover',
    });
  });

  it('owner mode → legacy flow (M1/M2/M3 decided by session)', () => {
    expect(decideEntry({ ...base, mode: 'owner', signedIn: true })).toEqual({ kind: 'legacy' });
  });

  it('signed in without a saved mode: owner profile → owner first; none → customer; unknown → wait', () => {
    const signedIn = { ...base, signedIn: true };
    expect(decideEntry({ ...signedIn, hasOwnerProfile: null })).toEqual({ kind: 'loading' });
    expect(decideEntry({ ...signedIn, hasOwnerProfile: true })).toEqual({ kind: 'legacy' });
    expect(decideEntry({ ...signedIn, hasOwnerProfile: false })).toEqual({
      kind: 'redirect',
      href: '/discover',
    });
  });
});

describe('signedOutHref', () => {
  it('goes to Khám phá only for customer mode with the flag on', () => {
    expect(signedOutHref(true, 'customer')).toBe('/discover');
    expect(signedOutHref(true, 'owner')).toBe('/login');
    expect(signedOutHref(true, null)).toBe('/login');
    expect(signedOutHref(false, 'customer')).toBe('/login');
  });
});

describe('destinationFor (M17)', () => {
  it('to customer always lands on Khám phá', () => {
    expect(destinationFor('customer', false, null)).toBe('/discover');
    expect(destinationFor('customer', true, '/today')).toBe('/discover');
  });
  it('to owner: no session → M1; session → server decision; unknown → M1', () => {
    expect(destinationFor('owner', false, null)).toBe('/login');
    expect(destinationFor('owner', true, '/today')).toBe('/today');
    expect(destinationFor('owner', true, '/setup')).toBe('/setup');
    expect(destinationFor('owner', true, null)).toBe('/login');
  });
});

describe('isAppMode', () => {
  it('accepts only the two known values', () => {
    expect(isAppMode('customer')).toBe(true);
    expect(isAppMode('owner')).toBe(true);
    expect(isAppMode('admin')).toBe(false);
    expect(isAppMode(null)).toBe(false);
  });
});
