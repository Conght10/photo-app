// Tách từ push.ts (giữ nguyên hành vi). Import có đuôi `.ts` vì Edge Function (Deno) dùng trực tiếp theo đường dẫn tương đối.

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type Payload = Record<string, unknown>;

export const str = (p: Payload, key: string): string | null =>
  typeof p[key] === 'string' ? (p[key] as string) : null;
export const int = (p: Payload, key: string): number | null =>
  typeof p[key] === 'number' && Number.isSafeInteger(p[key]) ? (p[key] as number) : null;
export const bookingIdOf = (p: Payload): string | null => {
  const id = str(p, 'bookingId');
  return id && UUID.test(id) ? id : null;
};

export function vnd(amount: number): string {
  const grouped = Math.abs(amount)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${amount < 0 ? '-' : ''}${grouped} ₫`;
}

export function parts(iso: string, timeZone: string): { day: string; time: string } | null {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return null;
  // Tự ghép từ formatToParts: dấu phân cách của Intl khác nhau giữa ICU (Node/Deno/Hermes).
  const got: Record<string, string> = {};
  for (const part of new Intl.DateTimeFormat('en-GB', {
    timeZone,
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(ms))) {
    got[part.type] = part.value;
  }
  return { day: `${got.day}/${got.month}`, time: `${got.hour}:${got.minute}` };
}

export const when = (iso: string | null, tz: string): string | null => {
  const p = iso ? parts(iso, tz) : null;
  return p ? `${p.day} ${p.time}` : null;
};
