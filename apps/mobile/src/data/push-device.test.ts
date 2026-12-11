import type { PushPermission, PushPlatform } from '@/lib/notifications';
import { createPushDevice } from './push-device';

type Opts = {
  supported?: boolean;
  projectId?: string | null;
  status?: PushPermission;
  canAskAgain?: boolean;
  answer?: PushPermission;
  token?: string;
};

function setup(o: Opts = {}, registerOk = true) {
  const calls = {
    request: 0,
    settings: 0,
    registered: [] as string[],
    unregistered: [] as string[],
  };
  const platform: PushPlatform = {
    supported: () => o.supported ?? true,
    projectId: () => (o.projectId === undefined ? 'proj-1' : o.projectId),
    os: () => 'android',
    permission: async () => ({ status: o.status ?? 'granted', canAskAgain: o.canAskAgain ?? true }),
    requestPermission: async () => {
      calls.request++;
      return o.answer ?? 'granted';
    },
    token: async () => o.token ?? 'ExponentPushToken[abc1234567]',
    openSettings: async () => {
      calls.settings++;
    },
  };
  const device = createPushDevice({
    platform,
    register: async (token) => {
      calls.registered.push(token);
      return registerOk ? { ok: true, value: undefined } : { ok: false, error: 'NETWORK' };
    },
    unregister: async (token) => {
      calls.unregistered.push(token);
      return { ok: true, value: undefined };
    },
  });
  return { device, calls };
}

describe('push device', () => {
  it('enable: asks once, registers the token', async () => {
    const { device, calls } = setup({ status: 'undetermined', answer: 'granted' });
    expect(await device.enable()).toBe('enabled');
    expect(calls.request).toBe(1);
    expect(calls.registered).toEqual(['ExponentPushToken[abc1234567]']);
  });

  it('enable: user says no → denied, nothing registered', async () => {
    const { device, calls } = setup({ status: 'undetermined', answer: 'denied' });
    expect(await device.enable()).toBe('denied');
    expect(calls.registered).toEqual([]);
  });

  it('enable: permanently blocked → opens system settings instead of asking', async () => {
    const { device, calls } = setup({ status: 'denied', canAskAgain: false });
    expect(await device.enable()).toBe('blocked');
    expect(calls.request).toBe(0);
    expect(calls.settings).toBe(1);
  });

  it('enable: simulator/web and missing EAS projectId are reported, not crashed', async () => {
    expect(await setup({ supported: false }).device.enable()).toBe('unsupported');
    expect(await setup({ projectId: null }).device.enable()).toBe('unconfigured');
  });

  it('enable: server error is reported', async () => {
    expect(await setup({}, false).device.enable()).toBe('error');
  });

  it('sync never shows the permission dialog', async () => {
    const { device, calls } = setup({ status: 'undetermined' });
    expect(await device.sync()).toBeNull();
    expect(calls.request).toBe(0);
    expect(calls.registered).toEqual([]);
  });

  it('sync registers once per token when permission already granted', async () => {
    const { device, calls } = setup();
    expect(await device.sync()).toBe('enabled');
    expect(await device.sync()).toBe('enabled');
    expect(calls.registered).toHaveLength(1);
  });

  it('release removes this device token (sign-out)', async () => {
    const { device, calls } = setup();
    await device.sync();
    await device.release();
    expect(calls.unregistered).toEqual(['ExponentPushToken[abc1234567]']);
    await device.release();
    expect(calls.unregistered).toHaveLength(1);
  });
});
