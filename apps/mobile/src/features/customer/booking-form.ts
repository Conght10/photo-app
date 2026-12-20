import {
  computeDepositVnd,
  forcesApproval,
  normalizePhone,
  type BookingStatus,
  type LocalDate,
} from '@shotbook/shared';
import type { BookingContact, CustomerFailure, TrustLevel } from '@/data/customer-types';
import { customerScreenStrings } from './strings';

const s = customerScreenStrings.booking;

/** Bản nháp K3 (docs/25 §1.4): giữ qua K4 rồi khôi phục; không gửi lên server. */
export type BookingDraft = {
  slug: string;
  packageId: string | null;
  date: LocalDate | null;
  /** ISO UTC của giờ bắt đầu đã chọn. */
  startsAt: string | null;
  name: string;
  phone: string;
  zalo: string;
  location: string;
  note: string;
};

export const emptyDraft = (slug: string, packageId: string | null = null): BookingDraft => ({
  slug,
  packageId,
  date: null,
  startsAt: null,
  name: '',
  phone: '',
  zalo: '',
  location: '',
  note: '',
});

/** Chỉ để hiển thị; server tính lại từ gói (BR-01). */
export function breakdown(pkg: { priceVnd: number; depositPercent: number }) {
  const deposit = computeDepositVnd(pkg.priceVnd, pkg.depositPercent);
  return { total: pkg.priceVnd, deposit, remaining: pkg.priceVnd - deposit };
}

export type ContactCheck =
  | { ok: true; value: { name: string; phone: string; zalo: string | null } }
  | { ok: false; errors: { name?: string; phone?: string; zalo?: string } };

/** K3 #5: họ tên bắt buộc; SĐT VN bắt buộc (D17), chuẩn hoá E.164; Zalo để trống = cùng số. */
export function checkContact(input: { name: string; phone: string; zalo: string }): ContactCheck {
  const errors: { name?: string; phone?: string; zalo?: string } = {};
  const name = input.name.trim();
  if (name.length === 0 || name.length > 80) errors.name = s.nameRequired;
  const phone = normalizePhone(input.phone);
  if (!phone) errors.phone = s.phoneInvalid;
  let zalo: string | null = null;
  if (input.zalo.trim() !== '') {
    zalo = normalizePhone(input.zalo);
    if (!zalo) errors.zalo = s.phoneInvalid;
  }
  if (errors.name || errors.phone || errors.zalo || !phone) return { ok: false, errors };
  return { ok: true, value: { name, phone, zalo } };
}

export const toBookingContact = (c: {
  name: string;
  phone: string;
  zalo: string | null;
}): BookingContact => ({
  name: c.name,
  phone: c.phone,
  ...(c.zalo ? { zalo: c.zalo } : {}),
});

/** Việc còn thiếu trước khi giữ lịch (PriceBar vô hiệu + tóm tắt mờ, K3 #10). */
export function missingStep(draft: BookingDraft, hasPhone: boolean): 'time' | 'phone' | null {
  if (!draft.startsAt) return 'time';
  if (!hasPhone) return 'phone';
  return null;
}

/** Bậc Mới/Hạn chế: máy chủ luôn cho thợ duyệt trước (BR-75) → câu lưu ý khác (K3 #8). */
export const needsApproval = (level: TrustLevel | null): boolean =>
  level !== null && forcesApproval(level);

export type HoldFailureView = {
  message: string;
  /** Hành động đi kèm (nút trong banner). */
  action?: { kind: 'existing'; bookingId: string } | { kind: 'signIn' } | { kind: 'profile' };
  /** Ô giờ vừa bị người khác đặt → bỏ chọn giờ. */
  clearSlot?: boolean;
  /** Lỗi gắn dưới ô SĐT. */
  phoneError?: boolean;
};

/** Mã lỗi RPC (docs/28 §5.1) → câu báo tại chỗ (docs/25 K3 "Lỗi khi giữ lịch"). */
export function holdFailureView(
  f: CustomerFailure,
  ctx: { minNoticeHours: number | null; trust: TrustLevel | null },
): HoldFailureView {
  switch (f.error) {
    case 'SLOT_TAKEN':
      return { message: s.slotTaken, clearSlot: true };
    case 'TOO_SOON':
      return { message: s.tooSoon(ctx.minNoticeHours), clearSlot: true };
    case 'TOO_FAR':
      return { message: s.tooFar, clearSlot: true };
    case 'HOLD_LIMIT': {
      const existing = f.existingBookingId
        ? ({ kind: 'existing', bookingId: f.existingBookingId } as const)
        : undefined;
      const message =
        f.scope === 'per_owner'
          ? s.holdLimitOwner
          : needsApproval(ctx.trust)
            ? s.holdLimitPending
            : s.holdLimitAccount;
      return { message, ...(existing ? { action: existing } : {}) };
    }
    case 'RATE_LIMITED':
      return { message: s.rateLimited };
    case 'FORBIDDEN':
      return { message: s.forbidden };
    case 'VALIDATION':
      return f.detail === 'PHONE_REQUIRED'
        ? { message: s.phoneInvalid, phoneError: true }
        : { message: s.forbidden };
    case 'ACCOUNT_REQUIRED':
      return { message: s.forbidden, action: { kind: 'signIn' } };
    case 'NOT_FOUND':
      return { message: s.unavailable };
    default:
      return { message: customerScreenStrings.generic.offline };
  }
}

export type HoldOutcome =
  { kind: 'pay'; bookingId: string } | { kind: 'detail'; bookingId: string; toast: string };

/**
 * Sau khi giữ lịch (K3 "Hành động"): có hạn giữ cọc → K5; còn lại (cọc 0% hoặc bậc Mới/Hạn chế, BR-75) → K8
 * "Chờ thợ duyệt". Quyết theo kết quả server, không theo đoán ở client.
 */
export function holdOutcome(
  r: { bookingId: string; status: BookingStatus; holdExpiresAt: string | null },
  depositPercent: number,
  approval: { packageApproval?: boolean; tier?: boolean } = {},
): HoldOutcome {
  if (r.status === 'awaiting_deposit' && r.holdExpiresAt)
    return { kind: 'pay', bookingId: r.bookingId };
  const toast =
    depositPercent === 0
      ? s.requestToast
      : approval.packageApproval && !approval.tier
        ? s.approvalToast
        : s.sentToast;
  return { kind: 'detail', bookingId: r.bookingId, toast };
}

/** Giờ chọn còn nằm trong danh sách giờ trống của ngày? (đổi gói khác thời lượng → xoá giờ, K3 #2). */
export const slotStillValid = (startsAt: string | null, slots: readonly string[]): boolean =>
  startsAt !== null && slots.includes(startsAt);
