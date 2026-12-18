/** "Chờ" kiểu ngắn: 5 phút · 3 giờ · 2 ngày. */
export function formatAge(iso: string, now: number): string {
  const min = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60000));
  if (min < 60) return `${min} phút`;
  if (min < 60 * 48) return `${Math.floor(min / 60)} giờ`;
  return `${Math.floor(min / 1440)} ngày`;
}

const VN = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  dateStyle: 'short',
  timeStyle: 'short',
});
export function formatDateTime(iso: string): string {
  return VN.format(new Date(iso));
}

export const shortId = (id: string | null | undefined): string => (id ? id.slice(0, 8) : '—');
