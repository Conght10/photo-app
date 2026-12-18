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
