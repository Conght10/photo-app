import { publicTokenSchema } from '@shotbook/shared';

/** Token trang khách `/b/<token>` (32 ký tự URL-safe); sai dạng → `null` (không dùng nó vào URL hay log). */
export function parseBookingToken(raw: unknown): string | null {
  const v = publicTokenSchema.safeParse(raw);
  return v.success ? v.data : null;
}

/** Trang web của lịch (đường dự phòng khi app chưa có màn token): chỉ ghép với gốc đã cấu hình. */
export function webBookingUrl(baseUrl: string, token: string): string {
  return `${baseUrl.replace(/\/+$/, '')}/b/${token}`;
}
