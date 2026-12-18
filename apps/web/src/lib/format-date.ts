/** `2026-12-18` → `18/12/2026` (định dạng thuần từ chuỗi ngày lịch, không qua múi giờ). */
export function formatViDate(isoDate: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!m) return isoDate;
  return `${m[3]}/${m[2]}/${m[1]}`;
}
