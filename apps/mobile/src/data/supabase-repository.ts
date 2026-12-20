import {
  OCCUPYING_STATUSES,
  cleanExtras,
  ownerDiscoveryStatusSchema,
  ownerSetDiscoveryResultSchema,
  type Database,
  type Json,
} from '@shotbook/shared';
import { appUrl } from '@/lib/env';
import type { OwnerBooking } from '@/lib/booking-model';
import type { Db } from '@/lib/supabase';
import {
  parseRpc,
  timeOffDays,
  toAvailabilityRule,
  toBookingEvent,
  toOwnerBooking,
  toOwnerDiscovery,
  toOwnerProfile,
  type BookingRow,
} from './mappers';
import {
  DEFAULT_AVAILABILITY,
  TERMS_VERSION,
  type OwnerData,
  type OwnerDiscovery,
  type OwnerRepository,
  type Result,
} from './types';

type RpcName = keyof Database['public']['Functions'];

/** Lịch sử tải về máy: đủ cho màn Lịch/Khách ở quy mô một thợ; phân trang khi cần (docs/07). */
const BOOKING_LIMIT = 1000;
const EVENT_LIMIT = 500;

/**
 * Gọi RPC owner_* rồi đổi `{ok,error}` thành Result. Kiểu sinh tự động khai báo tham số "có default
 * null" là non-null (vd. p_client_id), nên nhận args thô ở đây; SQL mới là nơi kiểm tra (zod ở RPC).
 */
async function rpc(db: Db, fn: RpcName, args: Record<string, unknown>) {
  try {
    const { data, error } = await db.rpc(fn, args as never);
    if (error) return { ok: false, error: 'NETWORK' } as const;
    return parseRpc(data as Json);
  } catch {
    return { ok: false, error: 'NETWORK' } as const;
  }
}

const done = (r: Result<unknown>): Result => (r.ok ? { ok: true, value: undefined } : r);

function must<T>(res: { data: T | null; error: unknown }): T {
  if (res.error || res.data === null) throw new Error('load failed');
  return res.data;
}

function countOf(res: { count: number | null; error: unknown }): number {
  if (res.error) throw new Error('load failed');
  return res.count ?? 0;
}

const OFF: OwnerDiscovery = { enabled: false, isListed: false, state: 'off', blockedReasons: [] };

function discoveryOf(r: Result<Record<string, Json | undefined>>): OwnerDiscovery {
  if (!r.ok) return OFF;
  const p = ownerDiscoveryStatusSchema.safeParse(r.value);
  return p.success ? toOwnerDiscovery(p.data) : OFF;
}

export function createSupabaseRepository(db: Db): OwnerRepository {
  return {
    async load(): Promise<OwnerData | null> {
      // RLS chỉ trả dữ liệu của chính thợ (owner_id = auth.uid()).
      const own = await db.from('profiles').select('*').maybeSingle();
      if (own.error) throw new Error('load failed');
      const profile = own.data;
      if (!profile) return null;
      const [bookings, clients, packages, rules, timeOff, events, devices, discovery] = await Promise.all([
        db
          .from('bookings')
          .select('*, payments(kind, amount_vnd)')
          .is('deleted_at', null)
          .order('starts_at', { ascending: false })
          .limit(BOOKING_LIMIT),
        db.from('clients').select('id, name, phone, note').is('deleted_at', null).order('name'),
        db
          .from('packages')
          .select(
            'id, name, price_vnd, duration_min, deposit_percent, category_id, photo_count, location_count, delivery_days, extras, description, active, requires_approval',
          )
          .order('sort_order')
          .order('created_at'),
        db.from('availability_rules').select('weekday, start_time, end_time'),
        db.from('time_off').select('starts_at, ends_at').gte('ends_at', new Date().toISOString()),
        db
          .from('booking_events')
          .select('id, booking_id, created_at, event')
          .order('created_at', { ascending: false })
          .limit(EVENT_LIMIT),
        db.from('device_tokens').select('id', { count: 'exact', head: true }),
        // Lỗi/không đọc được → coi như tắt, không chặn tải app (M9 chỉ là một hàng).
        rpc(db, 'owner_get_discovery_status', {}),
      ]);
      return {
        profile: toOwnerProfile(profile, {
          appUrl: appUrl(),
          pushEnabled: countOf(devices) > 0,
        }),
        discovery: discoveryOf(discovery),
        bookings: (must(bookings) as BookingRow[])
          .map(toOwnerBooking)
          .filter((b): b is OwnerBooking => b !== null),
        clients: must(clients).map((c) => ({
          id: c.id,
          name: c.name,
          phone: c.phone,
          privateNote: c.note,
        })),
        packages: must(packages).map((p) => ({
          id: p.id,
          name: p.name,
          priceVnd: p.price_vnd,
          durationMin: p.duration_min,
          depositPercent: p.deposit_percent,
          description: p.description ?? '',
          active: p.active,
          requiresApproval: p.requires_approval,
          includes: {
            categoryId: p.category_id,
            photoCount: p.photo_count,
            locationCount: p.location_count,
            deliveryDays: p.delivery_days,
            extras: p.extras,
          },
        })),
        availability: must(rules).map(toAvailabilityRule),
        timeOffDays: timeOffDays(must(timeOff), profile.timezone),
        events: must(events)
          .map(toBookingEvent)
          .filter((e) => e !== null)
          .reverse(),
      };
    },

    async checkSlug(slug) {
      const r = await rpc(db, 'owner_check_slug', { p_slug: slug });
      if (!r.ok) return r.error === 'VALIDATION' ? { ok: true, value: false } : r;
      return { ok: true, value: r.value['available'] === true };
    },

    async completeOnboarding({ slug, displayName }) {
      return done(
        await rpc(db, 'owner_complete_onboarding', {
          p_slug: slug,
          p_display_name: displayName,
          p_terms_version: TERMS_VERSION,
        }),
      );
    },

    async createFirstPackage({ name, priceVnd, durationMin }) {
      try {
        // Giờ rảnh trước, gói sau: bỏ dở giữa chừng thì lần sau không tạo trùng gói (BF-01 "quay lại bước còn thiếu").
        const { count, error } = await db
          .from('availability_rules')
          .select('id', { count: 'exact', head: true });
        if (error) return { ok: false, error: 'NETWORK' };
        if (!count) {
          const ins = await db.from('availability_rules').insert(
            DEFAULT_AVAILABILITY.map((r) => ({
              weekday: r.weekday,
              start_time: r.start,
              end_time: r.end,
            })),
          );
          if (ins.error) return { ok: false, error: 'NETWORK' };
        }
        const pkg = await db
          .from('packages')
          .insert({ name, price_vnd: priceVnd, duration_min: durationMin, deposit_percent: 30 });
        // 23514 = check_violation (tên/giá/thời lượng ngoài giới hạn)
        if (pkg.error)
          return { ok: false, error: pkg.error.code === '23514' ? 'VALIDATION' : 'NETWORK' };
        return { ok: true, value: undefined };
      } catch {
        return { ok: false, error: 'NETWORK' };
      }
    },

    async savePackage({ id, name, priceVnd, durationMin, depositPercent, includes, description, active, requiresApproval }) {
      try {
        const row = {
          name,
          price_vnd: priceVnd,
          duration_min: durationMin,
          deposit_percent: depositPercent,
          ...(description === undefined ? {} : { description: description.trim() || null }),
          ...(active === undefined ? {} : { active }),
          // Gói cọc 0% bỏ qua cờ (BR-16): không lưu true để khỏi gây hiểu nhầm.
          ...(requiresApproval === undefined ? {} : { requires_approval: depositPercent > 0 && requiresApproval }),
          ...(includes
            ? {
                category_id: includes.categoryId,
                photo_count: includes.photoCount,
                location_count: includes.locationCount,
                delivery_days: includes.deliveryDays,
                extras: cleanExtras(includes.extras),
              }
            : {}),
        };
        const res = id
          ? await db.from('packages').update(row).eq('id', id).select('id')
          : await db.from('packages').insert(row).select('id');
        if (res.error)
          return { ok: false, error: res.error.code === '23514' ? 'VALIDATION' : 'NETWORK' };
        return res.data.length ? { ok: true, value: undefined } : { ok: false, error: 'NOT_FOUND' };
      } catch {
        return { ok: false, error: 'NETWORK' };
      }
    },

    async listCategories() {
      try {
        // RLS chỉ trả hàng active (docs/28 §2.7).
        const res = await db.from('shoot_categories').select('id, name').order('sort_order');
        if (res.error) return { ok: false, error: 'NETWORK' };
        return { ok: true, value: res.data.map((c) => ({ id: c.id, name: c.name })) };
      } catch {
        return { ok: false, error: 'NETWORK' };
      }
    },

    async setNotifyPrefs({ notifyTomorrow, notifyNewReviews }) {
      try {
        const session = await db.auth.getSession();
        const uid = session.data.session?.user.id;
        if (!uid) return { ok: false, error: 'NETWORK' };
        const row = {
          ...(notifyTomorrow === undefined ? {} : { notify_tomorrow: notifyTomorrow }),
          ...(notifyNewReviews === undefined ? {} : { notify_new_reviews: notifyNewReviews }),
        };
        const res = await db.from('profiles').update(row).eq('id', uid).select('id');
        if (res.error) return { ok: false, error: 'NETWORK' };
        return res.data.length ? { ok: true, value: undefined } : { ok: false, error: 'NOT_FOUND' };
      } catch {
        return { ok: false, error: 'NETWORK' };
      }
    },

    async setTrustedDirect(enabled) {
      try {
        const session = await db.auth.getSession();
        const uid = session.data.session?.user.id;
        if (!uid) return { ok: false, error: 'NETWORK' };
        const res = await db.from('profiles').update({ allow_trusted_direct: enabled }).eq('id', uid).select('id');
        return res.error ? { ok: false, error: 'NETWORK' } : res.data.length ? { ok: true, value: undefined } : { ok: false, error: 'NOT_FOUND' };
      } catch { return { ok: false, error: 'NETWORK' }; }
    },
    async getDiscoveryStatus() {
      const r = await rpc(db, 'owner_get_discovery_status', {});
      if (!r.ok) return r;
      const p = ownerDiscoveryStatusSchema.safeParse(r.value);
      return p.success ? { ok: true, value: toOwnerDiscovery(p.data) } : { ok: false, error: 'NETWORK' };
    },
    async setDiscovery(enabled) {
      const set = await rpc(db, 'owner_set_discovery', { p_enabled: enabled });
      if (!set.ok) return set;
      if (!ownerSetDiscoveryResultSchema.safeParse(set.value).success) return { ok: false, error: 'NETWORK' };
      // Kết quả set không có danh sách điều kiện → đọc lại trạng thái đầy đủ.
      return this.getDiscoveryStatus();
    },
    /** BR-81: duyệt = chuyển `pending_confirmation` → `awaiting_deposit` (giữ chỗ tính từ lúc duyệt). Từ chối = `setBookingStatus(..., 'cancelled')`. */
    async approveBooking(id) {
      return done(await rpc(db, 'owner_set_booking_status', { p_booking_id: id, p_to: 'awaiting_deposit' }));
    },

    async archivePackage(id) {
      try {
        const res = await db.from('packages').update({ active: false }).eq('id', id).select('id');
        if (res.error) return { ok: false, error: 'NETWORK' };
        return res.data.length ? { ok: true, value: undefined } : { ok: false, error: 'NOT_FOUND' };
      } catch {
        return { ok: false, error: 'NETWORK' };
      }
    },

    async setAvailability(rules) {
      // Một RPC = một giao dịch: sai thì giờ rảnh cũ giữ nguyên.
      return done(
        await rpc(db, 'owner_set_availability', {
          p_rules: rules.map((r) => ({ weekday: r.weekday, start: r.start, end: r.end })),
        }),
      );
    },

    async setDayOff(day, off) {
      try {
        // Múi giờ cố định +07:00 (Asia/Ho_Chi_Minh, không có DST) — khớp timeOffDays() của mappers.
        const start = `${day}T00:00:00+07:00`;
        const end = new Date(Date.parse(start) + 24 * 3600 * 1000).toISOString();
        const res = off
          ? await db.from('time_off').insert({ starts_at: start, ends_at: end })
          : await db.from('time_off').delete().gte('starts_at', start).lte('ends_at', end);
        return res.error ? { ok: false, error: 'NETWORK' } : { ok: true, value: undefined };
      } catch {
        return { ok: false, error: 'NETWORK' };
      }
    },

    async changeSlug(slug) {
      return done(await rpc(db, 'owner_change_slug', { p_slug: slug }));
    },

    async requestAccountDeletion() {
      return done(await rpc(db, 'owner_request_account_deletion', {}));
    },

    async updateBank({ bin, accountNo, accountName }) {
      return done(
        await rpc(db, 'owner_update_bank', {
          p_bin: bin,
          p_account_no: accountNo,
          p_account_name: accountName,
        }),
      );
    },

    async setBookingStatus(id, to, extra = {}) {
      return done(
        await rpc(db, 'owner_set_booking_status', {
          p_booking_id: id,
          p_to: to,
          p_amount_vnd: extra.amountVnd ?? null,
          p_refund_vnd: extra.refundVnd ?? null,
          p_note: extra.note ?? null,
        }),
      );
    },

    async rotateBookingToken(id) {
      const r = await rpc(db, 'owner_rotate_booking_token', { p_booking_id: id });
      if (!r.ok) return r;
      const publicToken = r.value['publicToken'];
      return typeof publicToken === 'string'
        ? { ok: true, value: { publicToken } }
        : { ok: false, error: 'VALIDATION' };
    },

    async updateClient({ id, name, phone, note }) {
      try {
        const res = await db.from('clients').update({ name, phone, note }).eq('id', id).select('id');
        // 23505 = unique (owner_id, phone); 23514 = check_violation
        if (res.error) {
          const code = res.error.code;
          if (code === '23505') {
            // Unique tính cả khách đã xoá mềm (đang ẩn): báo riêng để thợ không bối rối.
            const hidden = await db
              .from('clients')
              .select('id', { count: 'exact', head: true })
              .eq('phone', phone)
              .not('deleted_at', 'is', null);
            return { ok: false, error: !hidden.error && hidden.count ? 'PHONE_OF_DELETED_CLIENT' : 'PHONE_TAKEN' };
          }
          return { ok: false, error: code === '23514' ? 'VALIDATION' : 'NETWORK' };
        }
        return res.data.length ? { ok: true, value: undefined } : { ok: false, error: 'NOT_FOUND' };
      } catch {
        return { ok: false, error: 'NETWORK' };
      }
    },

    async deleteClient(id) {
      try {
        const active = await db
          .from('bookings')
          .select('id', { count: 'exact', head: true })
          .eq('client_id', id)
          .is('deleted_at', null)
          .in('status', [...OCCUPYING_STATUSES]);
        if (active.error) return { ok: false, error: 'NETWORK' };
        if ((active.count ?? 0) > 0) return { ok: false, error: 'CLIENT_HAS_ACTIVE_BOOKING' };
        // Xoá mềm (CLAUDE.md §3): lịch cũ giữ nguyên tên/SĐT đã chụp lại trên lịch.
        const res = await db
          .from('clients')
          .update({ deleted_at: new Date().toISOString() })
          .eq('id', id)
          .select('id');
        if (res.error) return { ok: false, error: 'NETWORK' };
        return res.data.length ? { ok: true, value: undefined } : { ok: false, error: 'NOT_FOUND' };
      } catch {
        return { ok: false, error: 'NETWORK' };
      }
    },

    async rescheduleBooking(id, newStartsAt) {
      return done(
        await rpc(db, 'owner_reschedule_booking', {
          p_booking_id: id,
          p_new_starts_at: newStartsAt,
        }),
      );
    },

    async registerDevice(token, platform) {
      return done(await rpc(db, 'owner_register_device', { p_token: token, p_platform: platform }));
    },

    async unregisterDevice(token) {
      try {
        const { error } = await db.from('device_tokens').delete().eq('expo_token', token);
        return error ? { ok: false, error: 'NETWORK' } : { ok: true, value: undefined };
      } catch {
        return { ok: false, error: 'NETWORK' };
      }
    },

    async createManualBooking(d) {
      const r = await rpc(db, 'owner_create_manual_booking', {
        p_client_id: d.client.kind === 'existing' ? d.client.id : null,
        p_client: d.client.kind === 'new' ? { name: d.client.name, phone: d.client.phone } : null,
        p_package_id: d.packageId,
        p_custom:
          d.packageId === null
            ? {
                name: d.packageName,
                priceVnd: d.totalVnd,
                durationMin: d.durationMin,
                depositVnd: d.depositVnd,
              }
            : null,
        p_starts_at: d.startsAt,
        p_paid_deposit_vnd: d.paidVnd,
        p_location: null,
        p_note: null,
      });
      if (!r.ok) return r;
      const bookingId = r.value['bookingId'];
      return typeof bookingId === 'string'
        ? { ok: true, value: { bookingId } }
        : { ok: false, error: 'VALIDATION' };
    },
  };
}
