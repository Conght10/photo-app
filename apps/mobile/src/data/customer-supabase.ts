import {
  customerBookingPaymentResultSchema,
  customerClaimPaidResultSchema,
  customerCreateBookingSchema,
  customerCreateBookingResultSchema,
  customerEnsureProfileResultSchema,
  customerEnsureProfileSchema,
  customerGetBookingResultSchema,
  customerGetMeResultSchema,
  customerListBookingsResultSchema,
  customerListBookingsSchema,
  customerOkResultSchema,
  customerRegisterDeviceSchema,
  bookingIdSchema,
  phoneSchema,
  type Database,
} from '@shotbook/shared';
import type { Db } from '@/lib/supabase';
import {
  mapBooking,
  mapCreated,
  mapListPage,
  mapMe,
  mapPayment,
  NETWORK,
  parseRpcResult,
} from './customer-mappers';
import type { PublicReads } from './customer-public';
import { createPublicSource } from './customer-public-source';
import { createSupabaseSocial } from './customer-supabase-social';
import type {
  CustomerFailure,
  CustomerMe,
  CustomerRepository,
  CustomerResult,
  ProfilePatch,
} from './customer-types';

type RpcName = keyof Database['public']['Functions'];
type Fail = CustomerFailure & { ok: false };

const invalid = (detail?: string): Fail => ({
  ok: false,
  error: 'VALIDATION',
  ...(detail ? { detail } : {}),
});

/** Lỗi zod ở biên → VALIDATION (kèm `PHONE_REQUIRED` khi sai SĐT, để UI chỉ vào ô SĐT). */
function validationOf(error: { issues: { message: string }[] }): Fail {
  const phone = error.issues.some(
    (i) => i.message === 'PHONE_REQUIRED' || i.message === 'PHONE_INVALID',
  );
  return invalid(phone ? 'PHONE_REQUIRED' : undefined);
}

/** `permission denied` (42501) = chưa đăng nhập (vai `anon` không có quyền gọi `customer_*`). */
const AUTH_DENIED = '42501';

export type CustomerSupabaseOptions = {
  now?: () => Date;
  /** Gốc API web cho khách chưa đăng nhập; mặc định `EXPO_PUBLIC_APP_URL` (thiếu → lỗi rõ khi guest đọc). */
  webBaseUrl?: string | null;
  fetch?: (url: string) => Promise<{ status: number; json: () => Promise<unknown> }>;
};

export function createSupabaseCustomerRepository(
  db: Db,
  opts: CustomerSupabaseOptions = {},
): CustomerRepository {
  const now = opts.now ?? (() => new Date());

  async function call<T>(
    fn: RpcName,
    args: Record<string, unknown>,
    parse: (data: unknown) => CustomerResult<T>,
  ): Promise<CustomerResult<T>> {
    try {
      const { data, error } = await db.rpc(fn, args as never);
      if (error)
        return error.code === AUTH_DENIED ? { ok: false, error: 'ACCOUNT_REQUIRED' } : NETWORK;
      return parse(data);
    } catch {
      return NETWORK;
    }
  }

  async function sessionUser(): Promise<{ id: string | null; email: string | null }> {
    try {
      const { data } = await db.auth.getSession();
      const u = data.session?.user;
      return { id: u?.id ?? null, email: u?.email ?? null };
    } catch {
      return { id: null, email: null };
    }
  }

  const reads: PublicReads = {
    rpc: call,
    mediaUrl: (path) => db.storage.from('portfolio-public').getPublicUrl(path).data.publicUrl,
    now,
  };

  const web = {
    baseUrl:
      opts.webBaseUrl === undefined ? (process.env.EXPO_PUBLIC_APP_URL ?? null) : opts.webBaseUrl,
    fetch: opts.fetch ?? ((url) => fetch(url)),
  };

  const publicSource = createPublicSource({
    hasSession: async () => (await sessionUser()).id !== null,
    rpc: reads,
    web,
    isSelf: async (s) => {
      // Thợ xem trang của chính mình: RLS cho thợ đọc `profiles` của mình (khách thường: 0 dòng).
      try {
        const own = await db.from('profiles').select('slug').eq('slug', s).maybeSingle();
        return own.data?.slug === s;
      } catch {
        return false;
      }
    },
  });

  const social = createSupabaseSocial({
    call,
    web,
    mediaUrl: reads.mediaUrl,
  });

  const getMe = async (): Promise<CustomerResult<CustomerMe>> => {
    const r = await call('customer_get_me', {}, (d) =>
      parseRpcResult(d, customerGetMeResultSchema, (v) => v),
    );
    if (!r.ok) return r;
    const { email } = await sessionUser();
    return { ok: true, value: mapMe(r.value, email) };
  };

  const done = (fn: RpcName, args: Record<string, unknown>) =>
    call(fn, args, (d) => parseRpcResult(d, customerOkResultSchema, () => undefined));

  return {
    ...social,
    async ensureProfile(input) {
      const v = customerEnsureProfileSchema.safeParse(input);
      if (!v.success) return validationOf(v.error);
      const r = await call(
        'customer_ensure_profile',
        {
          p_display_name: v.data.displayName,
          p_phone: v.data.phone ?? null,
          p_terms_version: v.data.termsVersion,
          p_device_hash: v.data.deviceHash ?? null,
        },
        (d) => parseRpcResult(d, customerEnsureProfileResultSchema, () => undefined),
      );
      // `ensure` không trả trust/thông báo → đọc lại bằng customer_get_me.
      return r.ok ? getMe() : r;
    },

    getMe,

    async updateProfile(patch: ProfilePatch) {
      const { id } = await sessionUser();
      if (!id) return { ok: false, error: 'ACCOUNT_REQUIRED' };
      const row: Database['public']['Tables']['customer_profiles']['Update'] = {};
      if (patch.displayName !== undefined) {
        const name = patch.displayName.trim();
        if (name.length < 1 || name.length > 80) return invalid();
        row.display_name = name;
      }
      if (patch.phone !== undefined) {
        if (patch.phone !== null) {
          const p = phoneSchema.safeParse(patch.phone);
          if (!p.success) return invalid('PHONE_REQUIRED');
          row.phone = p.data;
        } else row.phone = null;
      }
      if (patch.notifyShootReminders !== undefined)
        row.notify_shoot_reminders = patch.notifyShootReminders;
      if (patch.notifyReviewPrompts !== undefined)
        row.notify_review_prompts = patch.notifyReviewPrompts;
      if (Object.keys(row).length > 0) {
        try {
          // Column grant: chỉ 4 cột trên; RLS chỉ cho khách `active` sửa hồ sơ của mình.
          const res = await db.from('customer_profiles').update(row).eq('id', id).select('id');
          if (res.error) {
            if (res.error.code === '23505')
              return { ok: false, error: 'ALREADY_EXISTS', detail: 'PHONE_IN_USE' };
            if (res.error.code === '23514') return invalid();
            return res.error.code === AUTH_DENIED ? { ok: false, error: 'FORBIDDEN' } : NETWORK;
          }
          if (res.data.length === 0) return { ok: false, error: 'FORBIDDEN' };
        } catch {
          return NETWORK;
        }
      }
      return getMe();
    },

    async getPhotographerPage(slug) {
      const page = await publicSource.getPhotographerPage(slug);
      if (!page.ok || (await sessionUser()).id === null) return page;
      // Đã đăng nhập: tô tim theo `customer_get_saved_ids` (lỗi → coi như chưa lưu, không chặn trang).
      const ids = await social.getSavedIds();
      return { ok: true, value: { ...page.value, saved: ids.ok && ids.value.includes(page.value.slug) } };
    },

    getSlots: publicSource.getSlots,

    async createBooking(input) {
      const v = customerCreateBookingSchema.safeParse({
        slug: input.slug,
        packageId: input.packageId,
        startsAt: input.startsAt,
        contact: {
          ...(input.contact.name ? { name: input.contact.name } : {}),
          ...(input.contact.phone ? { phone: input.contact.phone } : {}),
          ...(input.contact.zalo ? { zalo: input.contact.zalo } : {}),
        },
        location: input.location,
        note: input.note,
        privacyVersion: input.privacyVersion,
        clientRequestId: input.clientRequestId,
        ...(input.entry ? { entry: input.entry } : {}),
      });
      if (!v.success) return validationOf(v.error);
      const d = v.data;
      return call(
        'customer_create_booking',
        {
          p_slug: d.slug,
          p_package_id: d.packageId,
          p_starts_at: d.startsAt,
          p_contact: d.contact,
          p_location: d.location ? d.location : null,
          p_note: d.note ? d.note : null,
          p_privacy_version: d.privacyVersion ?? null,
          p_client_request_id: d.clientRequestId ?? null,
          p_entry: d.entry ?? null,
        },
        (data) => parseRpcResult(data, customerCreateBookingResultSchema, mapCreated),
      );
    },

    async getBookingPayment(bookingId) {
      const v = bookingIdSchema.safeParse({ bookingId });
      if (!v.success) return { ok: false, error: 'NOT_FOUND' };
      return call('customer_get_booking_payment', { p_booking_id: bookingId }, (d) =>
        parseRpcResult(d, customerBookingPaymentResultSchema, mapPayment),
      );
    },

    async claimPaid(bookingId) {
      const v = bookingIdSchema.safeParse({ bookingId });
      if (!v.success) return { ok: false, error: 'NOT_FOUND' };
      return call('customer_claim_paid', { p_booking_id: bookingId }, (d) =>
        parseRpcResult(d, customerClaimPaidResultSchema, (r) => ({
          holdExpiresAt: r.holdExpiresAt ?? null,
        })),
      );
    },

    async listBookings(input) {
      let cursor: unknown = null;
      if (input.cursor) {
        try {
          cursor = JSON.parse(input.cursor);
        } catch {
          return invalid();
        }
      }
      const v = customerListBookingsSchema.safeParse({
        scope: input.scope,
        cursor,
        ...(input.limit !== undefined ? { limit: input.limit } : {}),
      });
      if (!v.success) return invalid();
      return call(
        'customer_list_bookings',
        { p_scope: v.data.scope, p_cursor: v.data.cursor ?? null, p_limit: v.data.limit },
        (d) => parseRpcResult(d, customerListBookingsResultSchema, mapListPage),
      );
    },

    async getBooking(bookingId) {
      const v = bookingIdSchema.safeParse({ bookingId });
      if (!v.success) return { ok: false, error: 'NOT_FOUND' };
      const r = await call('customer_get_booking', { p_booking_id: bookingId }, (d) =>
        parseRpcResult(d, customerGetBookingResultSchema, (x) => mapBooking(x, now().toISOString())),
      );
      // Chi tiết không có `canReview`: hỏi server (`review_eligible`) khi chưa đánh giá và buổi chụp đã qua.
      if (!r.ok || r.value.review || Date.parse(r.value.endsAt) > Date.parse(r.value.serverNow)) return r;
      const ctx = await social.getReviewContext(bookingId);
      return ctx.ok && ctx.value.eligible ? { ok: true, value: { ...r.value, canReview: true } } : r;
    },

    async registerDevice(token, platform) {
      const v = customerRegisterDeviceSchema.safeParse({ token, platform });
      if (!v.success) return invalid();
      return done('customer_register_device', {
        p_token: v.data.token,
        p_platform: v.data.platform,
      });
    },

    unregisterDevice: (token) => done('customer_unregister_device', { p_token: token }),
  };
}
