import { useEffect, useState } from 'react';
import { emailSchema, mockVerifyOtp, otpSchema } from './otp';
import { authStrings as s } from './strings';

/** Chờ trước khi cho gửi lại mã — tránh spam email (Supabase cũng giới hạn phía server). */
export const RESEND_COOLDOWN_S = 60;

/** Trạng thái luồng OTP email dùng chung cho đăng nhập (M1) và xác thực lại (BR-12). */
export function useEmailOtp({
  fixedEmail,
  onVerified,
  autoSubmit = false,
}: {
  fixedEmail?: string | undefined;
  onVerified: () => void;
  /** Đủ 6 số thì tự xác nhận (đăng nhập). Xác thực lại để thợ tự bấm. */
  autoSubmit?: boolean;
}) {
  const [email, setEmail] = useState(fixedEmail ?? '');
  const [sent, setSent] = useState(false);
  const [code, setCodeState] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const send = () => {
    const parsed = emailSchema.safeParse(email);
    if (!parsed.success) {
      setError(s.emailInvalid);
      return;
    }
    setEmail(parsed.data);
    setError(null);
    setSent(true);
    setCooldown(RESEND_COOLDOWN_S);
  };

  const verify = (value = code) => {
    if (!otpSchema.safeParse(value).success) {
      setError(s.codeInvalid);
      return;
    }
    if (!mockVerifyOtp(value)) {
      setError(s.codeRejected);
      return;
    }
    setError(null);
    onVerified();
  };

  const setCode = (value: string) => {
    setCodeState(value);
    if (error) setError(null);
    if (autoSubmit && value.length === 6) verify(value);
  };

  const resend = () => {
    if (cooldown > 0) return;
    setCodeState('');
    setError(null);
    setCooldown(RESEND_COOLDOWN_S);
  };

  const changeEmail = () => {
    setSent(false);
    setCodeState('');
    setError(null);
  };

  return {
    email,
    setEmail,
    sent,
    code,
    setCode,
    error,
    cooldown,
    send,
    verify,
    resend,
    changeEmail,
  };
}

/** 59 → "0:59" */
export function formatCooldown(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
