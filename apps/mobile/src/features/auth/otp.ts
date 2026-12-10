import { z } from 'zod';

export const emailSchema = z.string().trim().toLowerCase().email().max(254);
export const otpSchema = z.string().regex(/^\d{6}$/);

/** Bản xem thử: mã "000000" mô phỏng mã sai để thấy trạng thái lỗi. */
export function mockVerifyOtp(code: string): boolean {
  return otpSchema.safeParse(code).success && code !== '000000';
}
