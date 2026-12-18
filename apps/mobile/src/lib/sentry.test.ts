import { initSentry } from './sentry';

describe('initSentry', () => {
  const original = process.env.EXPO_PUBLIC_SENTRY_DSN;
  afterEach(() => {
    if (original === undefined) delete process.env.EXPO_PUBLIC_SENTRY_DSN;
    else process.env.EXPO_PUBLIC_SENTRY_DSN = original;
  });

  it('does nothing without DSN (dev/test/CI)', async () => {
    delete process.env.EXPO_PUBLIC_SENTRY_DSN;
    await expect(initSentry()).resolves.toBe(false);
    process.env.EXPO_PUBLIC_SENTRY_DSN = '';
    await expect(initSentry()).resolves.toBe(false);
  });
});
