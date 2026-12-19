export const ERROR_HTTP_STATUS = {
  VALIDATION: 400,
  CAPTCHA: 403,
  NOT_FOUND: 404,
  SLOT_TAKEN: 409,
  TOO_SOON: 409,
  TOO_FAR: 409,
  HOLD_LIMIT: 409,
  INVALID_TRANSITION: 409,
  SLUG_UNAVAILABLE: 409,
  SLUG_COOLDOWN: 409,
  REAUTH_REQUIRED: 401,
  RATE_LIMITED: 429,
  INTERNAL: 500,
  ACCOUNT_REQUIRED: 401,
  FORBIDDEN: 403,
  NOT_ELIGIBLE: 409,
  LIMIT_REACHED: 409,
  ALREADY_EXISTS: 409,
  WINDOW_CLOSED: 409,
  ACTIVE_BOOKINGS: 409,
} as const;

export type ErrorCode = keyof typeof ERROR_HTTP_STATUS;

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly httpStatus: number;

  constructor(code: ErrorCode, message?: string) {
    super(message ?? code);
    this.name = 'AppError';
    this.code = code;
    this.httpStatus = ERROR_HTTP_STATUS[code];
  }
}

export function isErrorCode(value: unknown): value is ErrorCode {
  return typeof value === 'string' && Object.hasOwn(ERROR_HTTP_STATUS, value);
}

/**
 * Mã chi tiết `detail` đi kèm VALIDATION / NOT_ELIGIBLE / FORBIDDEN / ALREADY_EXISTS (docs/28 §5.1): chuỗi ổn định
 * để app chọn câu thông báo, không thêm mã HTTP. Chỉ liệt kê mã đã có RPC trả (bước E/K).
 */
export const ERROR_DETAILS = [
  'PHONE_REQUIRED',
  'PHONE_IN_USE',
  'FEATURE_DISABLED',
  // Bước G/F/I
  'SAME_REVIEWER_TOO_SOON',
  'FILES_PURGED',
  'CONTENT_REJECTED',
  'METHOD_UNSUPPORTED',
  'NO_CUSTOMER_ACCOUNT',
  'REASON_INVALID',
  // NOT_ELIGIBLE của đánh giá (review_eligible)
  'NOT_APP_BOOKING',
  'SELF_REVIEW',
  'ACCOUNT_INACTIVE',
  'ALREADY_REVIEWED',
  'NOT_COMPLETED',
  'NOT_CONFIRMED',
  'WINDOW_CLOSED',
  'RECENT_REVIEW',
] as const;
export type ErrorDetail = (typeof ERROR_DETAILS)[number];

/** `scope` kèm HOLD_LIMIT của `customer_create_booking` (docs/28 §5.1, D7, D21). */
export const HOLD_LIMIT_SCOPES = ['per_owner', 'per_account', 'restricted'] as const;
export type HoldLimitScope = (typeof HOLD_LIMIT_SCOPES)[number];
