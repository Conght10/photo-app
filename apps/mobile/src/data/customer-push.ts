import { expoPushPlatform } from '@/lib/notifications';
import { customerRepo } from './customer-repository';
import { createPushDevice } from './push-device';

/** Gắn/gỡ push của máy này với tài khoản KHÁCH (`customer_register_device`) — cùng logic với bản thợ. */
export const customerPushDevice = createPushDevice({
  platform: expoPushPlatform,
  register: async (token, os) => {
    const r = await customerRepo().registerDevice(token, os);
    return r.ok ? { ok: true, value: undefined } : { ok: false, error: 'NETWORK' };
  },
  unregister: async (token) => {
    const r = await customerRepo().unregisterDevice(token);
    return r.ok ? { ok: true, value: undefined } : { ok: false, error: 'NETWORK' };
  },
});
