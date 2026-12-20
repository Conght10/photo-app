import { bookingLinkConfig } from './booking-link-config';
import { parseBookingToken, webBookingUrl } from './booking-link';

const TOKEN = 'abcDEF123456abcDEF123456abcDEF12';

describe('/b/<token> deep link', () => {
  it('accepts only 32-char URL-safe tokens', () => {
    expect(parseBookingToken(TOKEN)).toBe(TOKEN);
    for (const bad of ['', 'short', `${TOKEN}x`, 'a/b'.padEnd(32, 'x'), undefined, ['x']])
      expect(parseBookingToken(bad)).toBeNull();
  });
  it('builds the web fallback URL without double slashes', () => {
    expect(webBookingUrl('https://shotbook.app/', TOKEN)).toBe(`https://shotbook.app/b/${TOKEN}`);
  });
  it('derives intent filter + associated domain from EXPO_PUBLIC_APP_URL (https only)', () => {
    const c = bookingLinkConfig('https://shotbook.app');
    expect(c?.associatedDomains).toEqual(['applinks:shotbook.app']);
    expect(c?.intentFilters[0]).toMatchObject({ autoVerify: true, data: [{ scheme: 'https', host: 'shotbook.app', pathPrefix: '/b/' }] });
    expect(bookingLinkConfig(undefined)).toBeNull();
    expect(bookingLinkConfig('http://localhost:3000')).toBeNull();
    expect(bookingLinkConfig('not a url')).toBeNull();
  });
});
