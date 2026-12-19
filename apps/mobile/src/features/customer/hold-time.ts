import { formatDayShort, formatTime, toLocalDate } from '@/lib/datetime';

/**
 * Còn bao nhiêu phút tới hạn giữ chỗ, theo GIỜ MÁY CHỦ (docs/25 K5 #1): lệch đồng hồ máy khách không làm sai.
 * `fetchedAtMs` = Date.now() lúc nhận `serverNow`.
 */
export function remainingMinutes(
  holdExpiresAt: string,
  serverNow: string,
  fetchedAtMs: number,
  nowMs: number,
): number {
  const serverNowAtFetch = Date.parse(serverNow);
  const current = serverNowAtFetch + (nowMs - fetchedAtMs);
  return Math.max(0, Math.ceil((Date.parse(holdExpiresAt) - current) / 60_000));
}

/** "15:30 T6 18/12" */
export function formatHoldDeadline(iso: string): string {
  return `${formatTime(iso)} ${formatDayShort(toLocalDate(iso))}`;
}
