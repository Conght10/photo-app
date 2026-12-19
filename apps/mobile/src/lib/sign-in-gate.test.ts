import { emptyDraft } from '@/features/customer/booking-form';
import { bookingDraftStore, isSignInReason, safeReturnTo, signInHref } from './sign-in-gate';

describe('safeReturnTo (no open redirect)', () => {
  it.each([
    ['/book/minh-anh?package=pk-portrait', '/book/minh-anh?package=pk-portrait'],
    ['/appointments', '/appointments'],
  ])('keeps in-app path %s', (input, expected) => {
    expect(safeReturnTo(input)).toBe(expected);
  });

  it.each([
    '//evil.example',
    'https://evil.example',
    'javascript:alert(1)',
    '/\\evil',
    '',
    undefined,
    42,
  ])('rejects %p', (input) => {
    expect(safeReturnTo(input)).toBe('/discover');
  });

  it('uses the given fallback', () => {
    expect(safeReturnTo('//x', '/')).toBe('/');
  });
});

describe('signInHref', () => {
  it('encodes returnTo and keeps the reason (docs/25 §1.4)', () => {
    const href = signInHref('hold', '/book/minh-anh?package=pk-portrait');
    expect(href).toBe('/sign-in?reason=hold&returnTo=%2Fbook%2Fminh-anh%3Fpackage%3Dpk-portrait');
  });
  it('sanitises an unsafe returnTo', () => {
    expect(signInHref('save', '//evil')).toBe('/sign-in?reason=save&returnTo=%2Fdiscover');
  });
});

describe('isSignInReason', () => {
  it('knows the seven gate reasons', () => {
    for (const r of ['hold', 'save', 'appointments', 'saved', 'account', 'review', 'report'])
      expect(isSignInReason(r)).toBe(true);
    expect(isSignInReason('x')).toBe(false);
  });
});

describe('bookingDraftStore', () => {
  afterEach(() => bookingDraftStore.clear());
  it('keeps the draft across K4 and clears it', () => {
    const draft = { ...emptyDraft('minh-anh', 'pk-portrait'), note: 'gần hồ' };
    bookingDraftStore.set(draft);
    expect(bookingDraftStore.get()).toEqual(draft);
    bookingDraftStore.clear();
    expect(bookingDraftStore.get()).toBeNull();
  });
});
