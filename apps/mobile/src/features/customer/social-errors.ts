import type { CustomerFailure } from '@/data/customer-types';
import { socialStrings } from './social-strings';

type Failure = Pick<CustomerFailure, 'error' | 'detail'>;

/** Lưu/bỏ lưu: lỗi mạng nói rõ; còn lại là câu chung (hành động idempotent, ít khi lỗi nghiệp vụ). */
export const saveErrorText = ({ error }: Failure): string =>
  error === 'NETWORK' ? socialStrings.save.offline : socialStrings.save.failed;

export function reviewErrorText({ error, detail }: Failure): string {
  const w = socialStrings.write;
  switch (error) {
    case 'ALREADY_EXISTS':
      return w.already;
    case 'INVALID_TRANSITION':
      return w.notEligible;
    case 'FORBIDDEN':
      return detail === 'WINDOW_CLOSED' ? w.windowClosed : w.failed;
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
  return r.failed;
}

export function markShootErrorText({ error, detail }: Failure): string {
  const s = socialStrings.shoot;
  return error === 'INVALID_TRANSITION' && detail === 'TOO_EARLY' ? s.tooEarly : s.failed;
}
