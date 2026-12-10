import { useEffect, useState } from 'react';
import { auth } from '@/data/auth';
import { authErrorText, emailSchema, otpSchema } from './otp';
import { authStrings as s } from './strings';

/** Chờ trước khi cho gửi lại mã — tránh spam email (Supabase cũng giới hạn phía server). */
export const RESEND_COOLDOWN_S = 60;

/** Trạng thái luồng OTP email dùng chung cho đăng nhập (M1) và xác thực lại (BR-12). */
export function useEmailOtp({
  fixedEmail,
  onVerified,
  autoSubmit = false,
  expectUserId,
}: {
  fixedEmail?: string | undefined;
  onVerified: () => void;
  /** Đủ 6 số thì tự xác nhận (đăng nhập). Xác thực lại để thợ tự bấm. */
  autoSubmit?: boolean;
  /** Xác thực lại (BR-12): phải ra đúng người đang đăng nhập; không tạo tài khoản mới. */
  expectUserId?: string | undefined;
}) {
  const [email, setEmail] = useState(fixedEmail ?? '');
  const [sent, setSent] = useState(false);
  const [code, setCodeState] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [busy, setBusy] = useState(false);
  const reauth = expectUserId !== undefined;

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const request = async (address: string): Promise<boolean> => {
    setBusy(true);
    const r = await auth.sendOtp(address, { createUser: !reauth });
    setBusy(false);
    if (!r.ok) {
      setError(authErrorText(r.error));
      return false;
    }
    setError(null);
    setCooldown(RESEND_COOLDOWN_S);
    return true;
  };

  const send = async () => {
    if (busy) return;
    const parsed = emailSchema.safeParse(email);
    if (!parsed.success) {
      setError(s.emailInvalid);
      return;
    }
    setEmail(parsed.data);
    if (await request(parsed.data)) setSent(true);
  };

  const verify = async (value = code) => {
    if (busy) return;
    if (!otpSchema.safeParse(value).success) {
      setError(s.codeInvalid);
      return;
    }
    setBusy(true);
    const r = await auth.verifyOtp(email, value, reauth ? { expectUserId } : {});
    setBusy(false);
    if (!r.ok) {
      setError(authErrorText(r.error));
      return;
    }
    setError(null);
    onVerified();
  };

  const setCode = (value: string) => {
    setCodeState(value);
    if (error) setError(null);
    if (autoSubmit && value.length === 6) void verify(value);
  };

  const resend = async () => {
    if (cooldown > 0 || busy) return;
    setCodeState('');
    await request(email);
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
    busy,
    send: () => void send(),
    verify: (value?: string) => void verify(value),
    resend: () => void resend(),
    changeEmail,
  };
}

/** 59 → "0:59" */
export function formatCooldown(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
