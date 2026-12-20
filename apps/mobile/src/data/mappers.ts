import {
  BOOKING_STATUSES,
  addDays,
  epochToLocalDate,
  type BookingStatus,
  type Json,
  type OwnerDiscoveryStatus,
  type Tables,
} from '@shotbook/shared';
import type { BookingEvent, OwnerBooking } from '@/lib/booking-model';
import type { AvailabilityRule, OwnerDiscovery, OwnerProfile, RepoError, Result } from './types';

/** Đổi hàng DB (snake_case) sang kiểu app — thuần, test được không cần Supabase. */

type PaymentRow = Pick<Tables<'payments'>, 'kind' | 'amount_vnd'>;
export type BookingRow = Tables<'bookings'> & { payments: PaymentRow[] };

/** Tiền đã nhận = cọc + phần còn lại − hoàn (khớp cách owner_set_booking_status tính v_paid). */
export function paidVnd(payments: readonly PaymentRow[]): number {
  return payments.reduce((sum, p) => sum + (p.kind === 'refund' ? -p.amount_vnd : p.amount_vnd), 0);
}

const isStatus = (s: string): s is BookingStatus =>
  (BOOKING_STATUSES as readonly string[]).includes(s);

export function toOwnerBooking(r: BookingRow): OwnerBooking | null {
  if (!isStatus(r.status)) return null;
  return {
    id: r.id,
    clientId: r.client_id,
    clientName: r.client_name,
    clientPhone: r.client_phone,
    packageName: r.package_name,
    startsAt: r.starts_at,
    endsAt: r.ends_at,
    location: r.location,
    note: r.note,
    totalVnd: r.total_vnd,
    depositVnd: r.deposit_vnd,
    paidVnd: paidVnd(r.payments),
    depositCode: r.deposit_code,
    publicToken: r.public_token,
    source: r.source === 'web' ? 'web' : r.source === 'app' ? 'app' : 'manual',
    status: r.status,
    holdExpiresAt: r.hold_expires_at,
    claimedPaidAt: r.client_claimed_paid_at,
  };
}

export function toOwnerProfile(
  r: Tables<'profiles'>,
  opts: { appUrl: string; pushEnabled: boolean },
): OwnerProfile {
  return {
    displayName: r.display_name,
    slug: r.slug,
    appUrl: opts.appUrl,
    bank:
      r.bank_bin && r.bank_account_no && r.bank_account_name
        ? {
            bin: r.bank_bin,
            accountLast4: r.bank_account_no.slice(-4),
            accountName: r.bank_account_name,
          }
        : null,
    bankChangedAt: r.bank_updated_at,
    slugChangedAt: r.slug_changed_at,
    pushEnabled: opts.pushEnabled,
    plan: r.plan === 'pro' ? 'pro' : 'free',
    notifyTomorrow: r.notify_tomorrow,
    notifyNewReviews: r.notify_new_reviews,
    allowTrustedDirect: r.allow_trusted_direct ?? true,
  };
}

/** "09:00:00" → "09:00" */
export function toAvailabilityRule(
  r: Pick<Tables<'availability_rules'>, 'weekday' | 'start_time' | 'end_time'>,
): AvailabilityRule {
  return { weekday: r.weekday, start: r.start_time.slice(0, 5), end: r.end_time.slice(0, 5) };
}

/** Mọi ngày lịch (theo múi giờ hồ sơ) mà khoảng nghỉ chạm tới — để tô ngày nghỉ ở M4/M7. */
export function timeOffDays(
  rows: readonly Pick<Tables<'time_off'>, 'starts_at' | 'ends_at'>[],
  tz: string,
): Set<string> {
  const days = new Set<string>();
  for (const r of rows) {
    const last = epochToLocalDate(Date.parse(r.ends_at) - 1, tz);
    let d = epochToLocalDate(Date.parse(r.starts_at), tz);
    days.add(d);
    // Đi từng ngày tới ngày cuối; giới hạn số vòng phòng dữ liệu hỏng.
    for (let i = 0; d !== last && i < 3660; i++) {
      d = addDays(d, 1);
      days.add(d);
    }
  }
  return days;
}

const EVENT_KINDS: readonly BookingEvent['kind'][] = [
  'created',
  'claimed_paid',
  'confirmed',
  'cancelled',
  'rescheduled',
  'completed',
  'expired',
  'awaiting_deposit',
  'approval_expired',
];

export function toBookingEvent(
  r: Pick<Tables<'booking_events'>, 'id' | 'booking_id' | 'created_at' | 'event'>,
): BookingEvent | null {
  const kind = EVENT_KINDS.find((k) => k === r.event);
  return kind ? { id: String(r.id), bookingId: r.booking_id, at: r.created_at, kind } : null;
}

const RPC_ERRORS: readonly RepoError[] = [
  'SLUG_UNAVAILABLE',
  'SLUG_COOLDOWN',
  'REAUTH_REQUIRED',
  'SLOT_TAKEN',
  'INVALID_TRANSITION',
  'VALIDATION',
  'NOT_FOUND',
  'FORBIDDEN',
];

/** RPC trả `{ok:true,...}` hoặc `{ok:false,error:'CODE'}` (rpc_error). Mã lạ → VALIDATION. */
export function parseRpc(data: Json | null): Result<Record<string, Json | undefined>> {
  if (data && typeof data === 'object' && !Array.isArray(data)) {
    if (data['ok'] === true) return { ok: true, value: data };
    const code = RPC_ERRORS.find((e) => e === data['error']);
    return { ok: false, error: code ?? 'VALIDATION' };
  }
  return { ok: false, error: 'VALIDATION' };
}

/** `owner_get_discovery_status` / `owner_set_discovery` (đã qua zod) → `OwnerDiscovery` của app. */
export function toOwnerDiscovery(s: OwnerDiscoveryStatus): OwnerDiscovery {
  return {
    enabled: s.enabled,
    isListed: s.isListed,
    state: s.state,
    blockedReasons: [...s.blockedReasons],
    checklist: s.checklist.map((c) => ({ code: c.code, ok: c.ok })),
    completeness: { done: s.completeness.done, total: s.completeness.total },
    approvedSamples: s.approvedSamples,
    neededSamples: s.needed.samples,
  };
}
