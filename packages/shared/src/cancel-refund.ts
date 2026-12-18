/** BF-08: lý do thợ huỷ/từ chối lịch. */
export const CANCEL_REASONS = ['client', 'busy', 'other'] as const;
export type CancelReason = (typeof CANCEL_REASONS)[number];

/** BF-08: khi đã nhận tiền, thợ bắt buộc chọn một trong ba. */
export const REFUND_CHOICES = ['full', 'partial', 'none'] as const;
export type RefundChoice = (typeof REFUND_CHOICES)[number];

export type RefundCheck =
  | { ok: true; refundVnd: number }
  | { ok: false; reason: 'CHOICE_REQUIRED' | 'AMOUNT_REQUIRED' | 'AMOUNT_TOO_HIGH' };

/**
 * BF-08: đổi lựa chọn hoàn tiền thành số đồng gửi `owner_set_booking_status(p_refund_vnd)`.
 * Khớp RPC: đã nhận tiền (`paidVnd > 0`) thì phải có `refundVnd` (0 = không hoàn), và `refundVnd <= paidVnd`.
 * Chưa nhận tiền → luôn 0, không cần chọn. Tiền hoàn do thợ chuyển ngoài app; đây chỉ là số ghi sổ.
 */
export function resolveRefund(
  choice: RefundChoice | null,
  paidVnd: number,
  partialVnd: number | null,
): RefundCheck {
  if (paidVnd <= 0) return { ok: true, refundVnd: 0 };
  if (choice === null) return { ok: false, reason: 'CHOICE_REQUIRED' };
  if (choice === 'none') return { ok: true, refundVnd: 0 };
  if (choice === 'full') return { ok: true, refundVnd: paidVnd };
  if (partialVnd === null || !Number.isSafeInteger(partialVnd) || partialVnd <= 0) {
    return { ok: false, reason: 'AMOUNT_REQUIRED' };
  }
  if (partialVnd > paidVnd) return { ok: false, reason: 'AMOUNT_TOO_HIGH' };
  return { ok: true, refundVnd: partialVnd };
}

/** Ghi chú lưu ở `bookings.cancel_reason` (≤ 300 ký tự): mã lý do, không chứa dữ liệu khách. */
export function cancelNote(reason: CancelReason): string {
  return `owner:${reason}`;
}
