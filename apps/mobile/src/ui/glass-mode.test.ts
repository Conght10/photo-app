import { resolveGlassMode } from './glass-mode';

describe('resolveGlassMode (ADR-016)', () => {
  it('uses system Liquid Glass only where iOS provides it', () => {
    expect(
      resolveGlassMode({ os: 'ios', liquidGlassAvailable: true, reduceTransparency: false }),
    ).toBe('liquid');
    expect(
      resolveGlassMode({ os: 'ios', liquidGlassAvailable: false, reduceTransparency: false }),
    ).toBe('blur');
  });

  it('avoids real blur on Android and blurs via CSS on web', () => {
    expect(
      resolveGlassMode({ os: 'android', liquidGlassAvailable: false, reduceTransparency: false }),
    ).toBe('tint');
    expect(
      resolveGlassMode({ os: 'web', liquidGlassAvailable: false, reduceTransparency: false }),
    ).toBe('blur');
  });

  it('honours Reduce Transparency on every platform', () => {
    for (const os of ['ios', 'android', 'web']) {
      expect(resolveGlassMode({ os, liquidGlassAvailable: true, reduceTransparency: true })).toBe(
        'solid',
      );
    }
  });
});
