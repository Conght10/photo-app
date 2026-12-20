import {
  canReschedule,
  canTransition,
  computeDepositVnd,
  isOccupying,
  MAX_DAYS_AHEAD,
  slugCooldownDaysLeft,
  slugSchema,
} from '@shotbook/shared';
import { validateAvailability } from '@/features/settings/owner-validation';
import type { OwnerBooking } from '@/lib/booking-model';
import {
  mockAvailability,
  mockBookings,
  mockClients,
  mockEvents,
  mockCategories,
  mockPackages,
  mockProfile,
  mockTakenSlugs,
  mockTimeOffDays,
} from '@/mocks/data';
import type { OwnerData, OwnerRepository, Result } from './types';

/**
 * Repository dữ liệu mẫu trong bộ nhớ (EXPO_PUBLIC_DATA_SOURCE=mock): chạy demo/test không cần Supabase.
 * Mô phỏng đúng quy tắc chính của RPC (chuyển trạng thái hợp lệ, slug trùng) để UI xử lý lỗi giống thật.
 */
export function initialMockData(): OwnerData {
  return {
    profile: { ...mockProfile },
    bookings: mockBookings.map((b) => ({ ...b })),
    clients: mockClients.map((c) => ({ ...c })),
    packages: mockPackages.map((p) => ({ ...p })),
    discovery: { enabled: false, isListed: false, state: 'off', blockedReasons: ['COVER_APPROVED', 'SAMPLES_MIN'] },
    availability: [...mockAvailability],
    timeOffDays: new Set(mockTimeOffDays),
    events: [...mockEvents],
  };
}

const ok = { ok: true, value: undefined } as const;
const fail = (error: Extract<Result, { ok: false }>['error']) => ({ ok: false, error }) as const;
let seq = 0;
const newId = (prefix: string) => `${prefix}${Date.now().toString(36)}${(seq++).toString(36)}`;

export function createMockRepository(seed: () => OwnerData = initialMockData) {
  let db = seed();
  /** Mô phỏng BR-12: lần xác nhận lại gần nhất đã quá 10 phút → RPC nhạy cảm trả REAUTH_REQUIRED. */
  let reauthRequired = false;
  /** SĐT của khách đã xoá mềm: unique thật vẫn tính, tạo lịch mới với SĐT này hồi sinh khách (migration A3). */
  const deletedPhones = new Set<string>();
  const patchBooking = (id: string, patch: Partial<OwnerBooking>) => {
    db = { ...db, bookings: db.bookings.map((b) => (b.id === id ? { ...b, ...patch } : b)) };
  };

  const repo: OwnerRepository = {
    load: async () => db,
    checkSlug: async (slug) =>
      ({ ok: true, value: slug === db.profile.slug || !mockTakenSlugs.has(slug) }) as const,
    async completeOnboarding({ slug, displayName }) {
      if (slug !== db.profile.slug && mockTakenSlugs.has(slug)) return fail('SLUG_UNAVAILABLE');
      db = { ...db, profile: { ...db.profile, slug, displayName } };
      return ok;
    },
    async createFirstPackage(input) {
      const pkg = { id: newId('p'), depositPercent: 30, ...input };
      db = { ...db, packages: [...db.packages, pkg] };
      return ok;
    },
    async savePackage({ id, ...rest }) {
      if (id) {
        if (!db.packages.some((p) => p.id === id)) return fail('NOT_FOUND');
        db = { ...db, packages: db.packages.map((p) => (p.id === id ? { ...p, ...rest } : p)) };
      } else {
        db = { ...db, packages: [...db.packages, { id: newId('p'), ...rest }] };
      }
      return ok;
    },
    async setTrustedDirect(enabled) {
      db = { ...db, profile: { ...db.profile, allowTrustedDirect: enabled } };
      return ok;
    },
    async getDiscoveryStatus() {
      return { ok: true, value: db.discovery };
    },
    async setDiscovery(enabled) {
      const state = enabled ? (db.discovery.blockedReasons.length ? 'paused' : 'live') : 'off';
      db = { ...db, discovery: { ...db.discovery, enabled, isListed: state === 'live', state } };
      return { ok: true, value: db.discovery };
    },
    async approveBooking(id) {
      const booking = db.bookings.find((item) => item.id === id);
      if (!booking || booking.status !== 'pending_confirmation') return fail('INVALID_TRANSITION');
      patchBooking(id, { status: booking.depositVnd > 0 ? 'awaiting_deposit' : 'confirmed' });
      db = { ...db, events: [...db.events, { id: newId('e'), bookingId: id, at: new Date().toISOString(), kind: booking.depositVnd > 0 ? 'awaiting_deposit' : 'confirmed' }] };
      return ok;
    },
    async listCategories() {
      return { ok: true as const, value: mockCategories.map((c) => ({ ...c })) };
    },
    async setNotifyPrefs(prefs) {
      db = {
        ...db,
        profile: {
          ...db.profile,
          ...(prefs.notifyTomorrow === undefined ? {} : { notifyTomorrow: prefs.notifyTomorrow }),
          ...(prefs.notifyNewReviews === undefined ? {} : { notifyNewReviews: prefs.notifyNewReviews }),
        },
      };
      return ok;
    },
    async archivePackage(id) {
      if (!db.packages.some((p) => p.id === id)) return fail('NOT_FOUND');
      db = { ...db, packages: db.packages.map((p) => (p.id === id ? { ...p, active: false } : p)) };
      return ok;
    },
    async setAvailability(rules) {
      // Giống RPC owner_set_availability: sai thì giữ nguyên bản cũ.
      if (validateAvailability(rules) !== null) return fail('VALIDATION');
      db = { ...db, availability: [...rules] };
      return ok;
    },
    async setDayOff(day, off) {
      const days = new Set(db.timeOffDays);
      if (off) days.add(day);
      else days.delete(day);
      db = { ...db, timeOffDays: days };
      return ok;
    },
    async registerDevice() {
      db = { ...db, profile: { ...db.profile, pushEnabled: true } };
      return ok;
    },
    async unregisterDevice() {
      db = { ...db, profile: { ...db.profile, pushEnabled: false } };
      return ok;
    },
    async changeSlug(slug) {
      if (slug === db.profile.slug) return ok;
      const left = slugCooldownDaysLeft(db.profile.slugChangedAt, Date.now());
      if (left > 0) return fail('SLUG_COOLDOWN');
      if (!slugSchema.safeParse(slug).success || mockTakenSlugs.has(slug))
        return fail('SLUG_UNAVAILABLE');
      db = { ...db, profile: { ...db.profile, slug, slugChangedAt: new Date().toISOString() } };
      return ok;
    },
    async requestAccountDeletion() {
      if (reauthRequired) return fail('REAUTH_REQUIRED');
      return ok;
    },
    async updateBank({ bin, accountNo, accountName }) {
      if (reauthRequired) return fail('REAUTH_REQUIRED');
      db = {
        ...db,
        profile: {
          ...db.profile,
          bank: { bin, accountLast4: accountNo.slice(-4), accountName },
          bankChangedAt: new Date().toISOString(),
        },
      };
      return ok;
    },
    async setBookingStatus(id, to, extra = {}) {
      const b = db.bookings.find((x) => x.id === id);
      if (!b) return fail('NOT_FOUND');
      if (!canTransition(b.status, to, 'owner')) return fail('INVALID_TRANSITION');
      // Giống owner_set_booking_status (BF-08): huỷ lịch đã xác nhận mà đã nhận tiền thì phải nói rõ hoàn bao nhiêu.
      if (b.status === 'confirmed' && to === 'cancelled') {
        if (b.paidVnd > 0 && extra.refundVnd === undefined) return fail('VALIDATION');
        if ((extra.refundVnd ?? 0) > b.paidVnd) return fail('VALIDATION');
      }
      const received =
        b.status === 'awaiting_deposit' && to === 'confirmed'
          ? (extra.amountVnd ?? b.depositVnd)
          : to === 'completed'
            ? (extra.amountVnd ?? 0)
            : 0;
      patchBooking(id, { status: to, paidVnd: b.paidVnd + received - (extra.refundVnd ?? 0) });
      const kind = to === 'no_show' ? null : to;
      if (kind)
        db = {
          ...db,
          events: [
            ...db.events,
            { id: newId('e'), bookingId: id, at: new Date().toISOString(), kind },
          ],
        };
      return ok;
    },
    async rotateBookingToken(id) {
      const target = db.bookings.find((x) => x.id === id);
      if (!target) return fail('NOT_FOUND');
      // Giống RPC: lịch đã huỷ/hết hạn không còn gì để thu hồi.
      if (target.status === 'cancelled' || target.status === 'expired') return fail('INVALID_TRANSITION');
      const publicToken = newId('t').padEnd(32, '0');
      patchBooking(id, { publicToken });
      return { ok: true, value: { publicToken } } as const;
    },
    async updateClient({ id, name, phone, note }) {
      if (!db.clients.some((c) => c.id === id)) return fail('NOT_FOUND');
      if (db.clients.some((c) => c.id !== id && c.phone === phone)) return fail('PHONE_TAKEN');
      if (deletedPhones.has(phone)) return fail('PHONE_OF_DELETED_CLIENT');
      db = {
        ...db,
        clients: db.clients.map((c) => (c.id === id ? { ...c, name, phone, privateNote: note } : c)),
      };
      return ok;
    },
    async deleteClient(id) {
      if (!db.clients.some((c) => c.id === id)) return fail('NOT_FOUND');
      if (db.bookings.some((b) => b.clientId === id && isOccupying(b.status)))
        return fail('CLIENT_HAS_ACTIVE_BOOKING');
      const gone = db.clients.find((c) => c.id === id);
      if (gone) deletedPhones.add(gone.phone);
      db = { ...db, clients: db.clients.filter((c) => c.id !== id) };
      return ok;
    },
    async rescheduleBooking(id, newStartsAt) {
      const b = db.bookings.find((x) => x.id === id);
      if (!b) return fail('NOT_FOUND');
      if (!canReschedule(b.status)) return fail('INVALID_TRANSITION');
      const startMs = Date.parse(newStartsAt);
      if (Number.isNaN(startMs) || startMs > Date.now() + MAX_DAYS_AHEAD * 24 * 3600 * 1000)
        return fail('VALIDATION');
      const endMs = startMs + (Date.parse(b.endsAt) - Date.parse(b.startsAt));
      // Giống exclusion constraint: không chồng lên lịch khác đang chiếm giờ.
      const clash = db.bookings.some(
        (o) =>
          o.id !== id &&
          isOccupying(o.status) &&
          startMs < Date.parse(o.endsAt) &&
          Date.parse(o.startsAt) < endMs,
      );
      if (clash) return fail('SLOT_TAKEN');
      patchBooking(id, {
        startsAt: new Date(startMs).toISOString(),
        endsAt: new Date(endMs).toISOString(),
      });
      db = {
        ...db,
        events: [
          ...db.events,
          { id: newId('e'), bookingId: id, at: new Date().toISOString(), kind: 'rescheduled' },
        ],
      };
      return ok;
    },
    async createManualBooking(d) {
      const input = d.client;
      let client =
        input.kind === 'existing' ? db.clients.find((c) => c.id === input.id) : undefined;
      if (input.kind === 'new') {
        const { name, phone } = input;
        client = db.clients.find((c) => c.phone === phone) ?? {
          id: newId('c'),
          name,
          phone,
          privateNote: null,
        };
        if (!db.clients.includes(client)) db = { ...db, clients: [...db.clients, client] };
        deletedPhones.delete(phone);
      }
      if (!client) return fail('NOT_FOUND');
      const id = newId('m');
      const pkg = db.packages.find((p) => p.id === d.packageId);
      const booking: OwnerBooking = {
        id,
        clientId: client.id,
        clientName: client.name,
        clientPhone: client.phone,
        packageName: d.packageName,
        startsAt: d.startsAt,
        endsAt: d.endsAt,
        location: null,
        note: null,
        totalVnd: d.totalVnd,
        depositVnd:
          d.paidVnd > 0
            ? d.paidVnd
            : pkg
              ? computeDepositVnd(pkg.priceVnd, pkg.depositPercent)
              : d.depositVnd,
        paidVnd: d.paidVnd,
        depositCode: 'SBMANUAL',
        publicToken: `manual${id}`.padEnd(32, '0'),
        status: d.paidVnd > 0 ? 'confirmed' : 'awaiting_deposit',
        holdExpiresAt: null,
        claimedPaidAt: null,
      };
      db = { ...db, bookings: [...db.bookings, booking] };
      return { ok: true, value: { bookingId: id } };
    },
  };

  return {
    repo,
    /** Chỉ dùng trong test. */
    replace(next: Partial<OwnerData>) {
      db = { ...db, ...next };
    },
    /** Chỉ dùng trong test. */
    setReauthRequired(next: boolean) {
      reauthRequired = next;
    },
    /** Chỉ dùng trong test. */
    reset() {
      db = seed();
      deletedPhones.clear();
    },
    snapshot: () => db,
  };
}
