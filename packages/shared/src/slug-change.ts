/** BF-12: đổi slug tối đa 1 lần/30 ngày; slug cũ giữ chuyển hướng 90 ngày. Khớp owner_change_slug. */
export const SLUG_COOLDOWN_DAYS = 30;
export const SLUG_REDIRECT_DAYS = 90;

const DAY_MS = 24 * 3600 * 1000;

/** Thời điểm sớm nhất được đổi lại; null = đổi được ngay (chưa đổi lần nào hoặc đã đủ 30 ngày). */
export function slugChangeAvailableAt(slugChangedAt: string | null, nowMs: number): Date | null {
  if (!slugChangedAt) return null;
  const at = Date.parse(slugChangedAt) + SLUG_COOLDOWN_DAYS * DAY_MS;
  return at > nowMs ? new Date(at) : null;
}

/** Số ngày còn phải chờ (làm tròn lên); 0 = đổi được ngay. */
export function slugCooldownDaysLeft(slugChangedAt: string | null, nowMs: number): number {
  const at = slugChangeAvailableAt(slugChangedAt, nowMs);
  return at ? Math.ceil((at.getTime() - nowMs) / DAY_MS) : 0;
}
