import type { CustomerFailure } from '@/data/customer-types';
import { asIneligibleReason } from '@/data/customer-social-types';
import { socialStrings } from './social-strings';

type Failure = Pick<CustomerFailure, 'error' | 'detail' | 'codes'>;

/** Lưu/bỏ lưu: lỗi mạng nói rõ; còn lại là câu chung (hành động idempotent, ít khi lỗi nghiệp vụ). */
export const saveErrorText = ({ error }: Failure): string =>
  error === 'NETWORK'
    ? socialStrings.save.offline
    : error === 'LIMIT_REACHED'
      ? socialStrings.save.limit
      : socialStrings.save.failed;

/** Một mã lý do server (`ReviewIneligibleReason`) → câu tiếng Việt; mã lạ → câu chung. */
export const ineligibleText = (reason: string | null | undefined): string => {
  const known = asIneligibleReason(reason);
  return known ? socialStrings.write.ineligible[known] : socialStrings.write.notEligible;
};

export function reviewErrorText({ error, codes }: Failure): string {
  const w = socialStrings.write;
  switch (error) {
    case 'ALREADY_EXISTS':
      return w.already;
    case 'NOT_ELIGIBLE':
      return ineligibleText(codes?.[0]);
    case 'WINDOW_CLOSED':
      return w.windowClosed;
    case 'FORBIDDEN':
      return w.ineligible.ACCOUNT_INACTIVE;
    case 'RATE_LIMITED':
      return w.rateLimited;
    case 'NOT_FOUND':
      return w.notFound;
    default:
      return w.failed;
  }
}

export function reportErrorText({ error }: Failure): string {
  const r = socialStrings.report;
  if (error === 'RATE_LIMITED') return r.rateLimited;
  if (error === 'NOT_FOUND') return r.notFound;
  if (error === 'ALREADY_EXISTS') return r.already;
  return r.failed;
}

export function markShootErrorText({ error }: Failure): string {
  const s = socialStrings.shoot;
  if (error === 'TOO_SOON') return s.tooEarly;
  if (error === 'WINDOW_CLOSED') return s.windowClosed;
  return s.failed;
}
