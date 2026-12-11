import {
  BOOKING_STATUSES,
  buildVietQrPayload,
  findBank,
  type BookingStatus,
} from '@shotbook/shared';
import { z } from 'zod';

/** Dữ liệu `public_get_booking` trả về (BR-14). Kiểm lại bằng zod: không tin mù dữ liệu từ DB. */
const rpcBookingSchema = z.object({
  status: z.enum(BOOKING_STATUSES),
  packageName: z.string(),
  startsAt: z.string(),
  photographer: z.object({
    displayName: z.string(),
    phone: z.string().nullable().optional(),
    cancelPolicy: z.string().nullable().optional(),
  }),
  holdExpiresAt: z.string().nullable().optional(),
  clientClaimedPaid: z.boolean().optional(),
  endsAt: z.string().optional(),
  location: z.string().nullable().optional(),
  totalVnd: z.number().int().nonnegative().optional(),
  depositVnd: z.number().int().nonnegative().optional(),
  depositCode: z.string().optional(),
  payment: z
    .object({ bankBin: z.string(), accountNo: z.string(), accountName: z.string() })
    .nullable()
    .optional(),
});

export type PublicPayment = {
  bankBin: string;
  bankShortName: string;
  accountNo: string;
  accountName: string;
  /** Sinh ở server bằng shared/vietqr.ts — một nguồn sự thật (docs/06). */
  qrPayload: string;
};

export type PublicBookingDetails = {
  holdExpiresAt: string | null;
  clientClaimedPaid: boolean;
  endsAt: string;
  location: string | null;
  totalVnd: number;
  depositVnd: number;
  depositCode: string;
  photographerPhone: string | null;
  cancelPolicy: string | null;
  payment: PublicPayment | null;
};

/** Phản hồi GET /api/public/bookings/:token. `details` = null sau ends_at + 30 ngày (BR-14). */
export type PublicBookingView = {
  status: BookingStatus;
  packageName: string;
  startsAt: string;
  photographerName: string;
  details: PublicBookingDetails | null;
};

export function toBookingView(raw: unknown): PublicBookingView | null {
  const parsed = rpcBookingSchema.safeParse(raw);
  if (!parsed.success) return null;
  const b = parsed.data;
  const base = {
    status: b.status,
    packageName: b.packageName,
    startsAt: b.startsAt,
    photographerName: b.photographer.displayName,
  };
  if (
    b.endsAt === undefined ||
    b.totalVnd === undefined ||
    b.depositVnd === undefined ||
    b.depositCode === undefined
  )
    return { ...base, details: null };

  let payment: PublicPayment | null = null;
  // Chỉ khi đang chờ cọc và có số tiền cọc (RPC đã lọc; kiểm lại ở đây cho chắc).
  if (b.payment && b.status === 'awaiting_deposit' && b.depositVnd > 0) {
    payment = {
      ...b.payment,
      bankShortName: findBank(b.payment.bankBin)?.shortName ?? b.payment.bankBin,
      qrPayload: buildVietQrPayload({
        bankBin: b.payment.bankBin,
        accountNo: b.payment.accountNo,
        amountVnd: b.depositVnd,
        addInfo: b.depositCode,
      }),
    };
  }
  return {
    ...base,
    details: {
      holdExpiresAt: b.holdExpiresAt ?? null,
      clientClaimedPaid: b.clientClaimedPaid ?? false,
      endsAt: b.endsAt,
      location: b.location ?? null,
      totalVnd: b.totalVnd,
      depositVnd: b.depositVnd,
      depositCode: b.depositCode,
      photographerPhone: b.photographer.phone ?? null,
      cancelPolicy: b.photographer.cancelPolicy ?? null,
      payment,
    },
  };
}
