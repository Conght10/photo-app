/**
 * Làm sạch dữ liệu trước khi gửi lỗi sang Sentry (docs/02, docs/14, docs/15; CLAUDE.md: không PII trong log/báo lỗi).
 * Hàm thuần, không phụ thuộc Sentry/React/Next/Expo: dùng được ở web (client + server) và mobile.
 * Ưu tiên "xoá thừa còn hơn lọt": có thể che nhầm một dãy số dài vô hại, không bao giờ để lọt SĐT/STK/token.
 */

const REDACTED = {
  email: '[email]',
  phone: '[phone]',
  number: '[number]',
  token: '[token]',
  jwt: '[jwt]',
  secret: '[redacted]',
} as const;

const UUID = '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}';

/**
 * Một regex nhiều nhánh, thử từ trái sang phải; nhánh đầu (UUID) được giữ nguyên để không phá id
 * khi che dãy số. Thứ tự: UUID → JWT → Bearer → email → /b/<token> → SĐT → dãy 6–19 chữ số.
 */
const PATTERN = new RegExp(
  [
    `(?<uuid>${UUID})`,
    '(?<jwt>eyJ[\\w-]+\\.[\\w-]+\\.[\\w-]+)',
    '(?<bearer>\\b(?:Bearer|Basic)\\s+[\\w.~+/=-]+)',
    '(?<email>[\\w.+%-]+@[\\w-]+(?:\\.[\\w-]+)+)',
    '(?<btoken>/b/[^/?#\\s"\'<>)]+)',
    // +84 912 345 678, (+84)912345678, 0912.345.678, 0912-345-678, 84912345678
    '(?<phone>(?:\\(?\\+\\s?84\\)?|\\b84|\\b0)[\\s.-]?\\d(?:[\\s.-]?\\d){7,9}\\b)',
    '(?<digits>(?<![\\d])\\d{6,19}(?!\\d))',
  ].join('|'),
  'g',
);

/** `?a=b&c=d` trong URL/đường dẫn (cần dạng `khoá=` để không cắt câu hỏi thông thường). */
const QUERY = /\?[\w%.[\]-]+=[^\s"'#<>]*/g;

export function scrubString(input: string): string {
  return input.replace(QUERY, '').replace(PATTERN, (...args) => {
    const groups = args[args.length - 1] as Record<string, string | undefined>;
    if (groups['uuid']) return groups['uuid'];
    if (groups['jwt']) return REDACTED.jwt;
    if (groups['bearer']) return REDACTED.secret;
    if (groups['email']) return REDACTED.email;
    if (groups['btoken']) return `/b/${REDACTED.token}`;
    if (groups['phone']) return REDACTED.phone;
    return REDACTED.number;
  });
}

/** Bỏ query/hash của URL, che token `/b/<token>` và các dãy số nhạy cảm trong đường dẫn. */
export function scrubUrl(url: string): string {
  const withoutQuery = url.split('#')[0]?.split('?')[0] ?? '';
  return scrubString(withoutQuery);
}

const DROP_KEYS = new Set([
  'authorization',
  'cookie',
  'cookies',
  'set-cookie',
  'x-api-key',
  'apikey',
  'token',
  'access_token',
  'refresh_token',
  'password',
  'body',
  'query_string',
  'query',
  'ip_address',
  'email',
  'username',
  'phone',
]);

const URL_KEYS = new Set(['url', 'from', 'to']);

const MAX_DEPTH = 8;

function scrubValue(
  value: unknown,
  key: string | undefined,
  depth: number,
  parent?: string,
): unknown {
  if (typeof value === 'string')
    return key && URL_KEYS.has(key) ? scrubUrl(value) : scrubString(value);
  if (value === null || typeof value !== 'object') return value;
  if (depth >= MAX_DEPTH) return '[truncated]';
  if (Array.isArray(value)) return value.map((v) => scrubValue(v, key, depth + 1, parent));
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value)) {
    // `request.data` = body/form; ở breadcrumb `data` là metadata (url/from/to) nên chỉ quét chuỗi.
    const drop = DROP_KEYS.has(k.toLowerCase()) || (k === 'data' && key === 'request');
    out[k] = drop ? REDACTED.secret : scrubValue(v, k, depth + 1, key);
  }
  return out;
}

/**
 * Dùng làm `beforeSend` (event) hoặc `beforeBreadcrumb` (breadcrumb) của Sentry: trả về bản sao đã làm sạch.
 * Header Authorization/Cookie, body, query string, email/IP người dùng bị thay bằng `[redacted]`.
 */
export function scrubEvent<T>(event: T): T {
  return scrubValue(event, undefined, 0) as T;
}
