import { z } from 'zod';
import { isOccupying, type BookingStatus } from './booking-status';
import { phoneSchema } from './schemas';

export const CLIENT_NAME_MAX = 80;
export const CLIENT_NOTE_MAX = 1000;

export type ClientEditInput = { name: string; phone: string; note: string };
export type ClientEditErrors = Partial<
  Record<'name' | 'phone' | 'note', 'REQUIRED' | 'INVALID' | 'TOO_LONG'>
>;

/** M8: sửa khách — khớp ràng buộc bảng clients (tên 1–80, SĐT E.164, ghi chú ≤1000). */
export const clientEditSchema = z.object({
  name: z.string().trim().min(1, 'REQUIRED').max(CLIENT_NAME_MAX, 'TOO_LONG'),
  phone: z.string().trim().min(1, 'REQUIRED').pipe(phoneSchema),
  note: z
    .string()
    .trim()
    .max(CLIENT_NOTE_MAX, 'TOO_LONG')
    .transform((v) => v || null),
});

const CODES: Record<string, 'REQUIRED' | 'INVALID' | 'TOO_LONG'> = {
  REQUIRED: 'REQUIRED',
  TOO_LONG: 'TOO_LONG',
  PHONE_INVALID: 'INVALID',
};

/** Ghi chú trống → null (xoá ghi chú); SĐT được chuẩn hoá về E.164. */
export function validateClientEdit(
  input: ClientEditInput,
):
  | { ok: true; value: { name: string; phone: string; note: string | null } }
  | { ok: false; errors: ClientEditErrors } {
  const r = clientEditSchema.safeParse(input);
  if (r.success) return { ok: true, value: r.data };
  const errors: ClientEditErrors = {};
  for (const issue of r.error.issues) {
    const field = issue.path[0];
    if (field === 'name' || field === 'phone' || field === 'note')
      errors[field] ??= CODES[issue.message] ?? 'INVALID';
  }
  return { ok: false, errors };
}

/**
 * Xoá mềm khách chỉ khi không còn lịch chưa kết thúc (chờ cọc, chờ duyệt, đã xác nhận) —
 * docs không nêu quy tắc riêng, nên chặn để khỏi mất dấu lịch đang chạy.
 */
export function countActiveBookings(bookings: readonly { status: BookingStatus }[]): number {
  return bookings.filter((b) => isOccupying(b.status)).length;
}
