import { z } from 'zod';
import type { AuthError } from '@/data/auth';
import { authStrings as s } from './strings';

export const emailSchema = z.string().trim().toLowerCase().email().max(254);
export const otpSchema = z.string().regex(/^\d{6}$/);

/** Lỗi đăng nhập → câu tiếng Việt trung tính (không lộ email có tài khoản hay không). Huỷ → im lặng. */
export function authErrorText(error: AuthError): string | null {
  switch (error) {
    case 'CODE_REJECTED':
      return s.codeRejected;
    case 'RATE_LIMITED':
      return s.rateLimited;
    case 'NETWORK':
      return s.network;
    case 'WRONG_ACCOUNT':
      return s.wrongAccount;
    case 'CANCELLED':
      return null;
  }
}
