import type { CancelReason, RefundChoice } from '@shotbook/shared';

/** Chuỗi hộp Huỷ/Từ chối lịch kèm hoàn cọc (BF-08). App chỉ ghi sổ, không chuyển tiền. */
export const cancelStrings = {
  reasonLabel: 'Lý do',
  reasons: {
    client: 'Khách huỷ',
    busy: 'Thợ bận',
    other: 'Lý do khác',
  } satisfies Record<CancelReason, string>,
  refundLabel: 'Tiền đã nhận',
  /** Nói rõ app không chuyển tiền: thợ tự hoàn ngoài app (ADR-006). */
  paidBody: (paid: string) =>
    `Bạn đã ghi nhận nhận ${paid}. Chọn số tiền bạn hoàn cho khách. Shotbook chỉ ghi sổ, bạn tự chuyển tiền hoàn cho khách bằng app ngân hàng.`,
  refundChoices: {
    full: 'Hoàn toàn bộ',
    partial: 'Hoàn một phần',
    none: 'Không hoàn',
  } satisfies Record<RefundChoice, string>,
  partialLabel: 'Số tiền hoàn',
  partialHint: (paid: string) => `Tối đa ${paid}.`,
  errors: {
    CHOICE_REQUIRED: 'Chọn hoàn tiền hay không hoàn.',
    AMOUNT_REQUIRED: 'Nhập số tiền hoàn lớn hơn 0 ₫.',
    AMOUNT_TOO_HIGH: (paid: string) => `Số hoàn không được lớn hơn số đã nhận (${paid}).`,
  },
  /** Dòng ghi sổ dưới lựa chọn, tránh hiểu nhầm là app đã chuyển tiền. */
  willRecord: (refund: string) => `Sẽ ghi sổ: bạn hoàn ${refund} cho khách (bạn tự chuyển).`,
  willRecordNone: 'Sẽ ghi sổ: không hoàn tiền.',
  doneWithRefund: 'Đã huỷ lịch. Nhớ chuyển tiền hoàn cho khách.',
  doneRejected: 'Đã từ chối lịch',
} as const;
