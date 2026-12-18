/**
 * Sinh file iCalendar (RFC 5545) cho một booking đã xác nhận. Hàm thuần, không phụ thuộc Node/DOM.
 * Giờ luôn ở UTC (hậu tố Z) nên không cần VTIMEZONE. Dòng kết thúc CRLF, gấp dòng ở 75 octet.
 */
export type IcsEvent = {
  /** Ổn định theo booking (không đổi giữa các lần tải) để lịch cập nhật thay vì tạo trùng. */
  uid: string;
  summary: string;
  description?: string | undefined;
  location?: string | undefined;
  startsAt: Date;
  endsAt: Date;
  /** Thời điểm sinh file. */
  stamp: Date;
};

const CRLF = '\r\n';
const MAX_LINE_OCTETS = 75;

/** Escape giá trị TEXT: `\` `;` `,` và xuống dòng (RFC 5545 §3.3.11). Bỏ ký tự điều khiển khác. */
export function escapeIcsText(value: string): string {
  return (
    value
      .replace(/\\/g, '\\\\')
      .replace(/;/g, String.raw`\;`)
      .replace(/,/g, '\\,')
      .replace(/\r\n|\r|\n/g, '\\n')
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
  );
}

/** `20261220T020000Z` */
export function formatIcsUtc(date: Date): string {
  if (Number.isNaN(date.getTime())) throw new RangeError('invalid date');
  return date
    .toISOString()
    .replace(/\.\d{3}Z$/, 'Z')
    .replace(/[-:]/g, '');
}

/** Gấp dòng: mỗi dòng ≤ 75 octet UTF-8 (không cắt giữa ký tự), dòng nối bắt đầu bằng một khoảng trắng. */
export function foldIcsLine(line: string): string {
  const enc = new TextEncoder();
  const parts: string[] = [];
  let current = '';
  let size = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    // Dòng nối mang thêm 1 octet khoảng trắng đầu dòng.
    const limit = parts.length === 0 ? MAX_LINE_OCTETS : MAX_LINE_OCTETS - 1;
    if (size + n > limit) {
      parts.push(current);
      current = '';
      size = 0;
    }
    current += ch;
    size += n;
  }
  parts.push(current);
  return parts.join(CRLF + ' ');
}

export function buildIcs(event: IcsEvent): string {
  if (event.endsAt.getTime() <= event.startsAt.getTime())
    throw new RangeError('endsAt must be after startsAt');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Shotbook//Booking//VI',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${escapeIcsText(event.uid)}`,
    `DTSTAMP:${formatIcsUtc(event.stamp)}`,
    `DTSTART:${formatIcsUtc(event.startsAt)}`,
    `DTEND:${formatIcsUtc(event.endsAt)}`,
    `SUMMARY:${escapeIcsText(event.summary)}`,
    ...(event.description ? [`DESCRIPTION:${escapeIcsText(event.description)}`] : []),
    ...(event.location ? [`LOCATION:${escapeIcsText(event.location)}`] : []),
    'STATUS:CONFIRMED',
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return lines.map(foldIcsLine).join(CRLF) + CRLF;
}
