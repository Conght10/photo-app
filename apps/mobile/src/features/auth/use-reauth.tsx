import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { auth, useAuth } from '@/data/auth';
import { googleAuthEnabled } from '@/lib/env';
import { BottomBar } from '@/ui/BottomBar';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { OtpInput } from '@/ui/OtpInput';
import { Body, ErrorText } from '@/ui/Text';
import { GoogleButton, OrDivider } from './GoogleButton';
import { authErrorText } from './otp';
import { authStrings } from './strings';
import { formatCooldown, useEmailOtp } from './use-email-otp';

/**
 * BR-12: xác nhận lại đây là bạn (mã gửi qua email hoặc đăng nhập lại Google) trước việc nhạy cảm
 * (đổi tài khoản nhận cọc, xoá tài khoản). Xong thì gọi `onVerified`; server vẫn tự kiểm lần đăng nhập
 * gần nhất ≤ 10 phút (RPC trả REAUTH_REQUIRED), nên đây chỉ là đường để có phiên mới — không nới BR-12.
 * Trả hai mảnh để màn tự đặt: `card` (nội dung) và `bar` (nút chính ở đáy, T3).
 */
export function useReauth({
  mailTo,
  onVerified,
}: {
  /** Câu "Mã sẽ gửi tới {email}" của màn gọi. */
  mailTo: (email: string) => string;
  onVerified: () => void;
}): { card: ReactNode; bar: ReactNode; reset: () => void } {
  const session = useAuth();
  const user = session.user;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const otp = useEmailOtp({
    fixedEmail: user?.email ?? undefined,
    expectUserId: user?.id,
    onVerified: () => {
      setError(null);
      onVerified();
    },
  });
  const canUseGoogle = googleAuthEnabled && (user?.providers.includes('google') ?? false);

  const reauthWithGoogle = async () => {
    if (!user) return;
    setBusy(true);
    const r = await auth.signInWithGoogle({ expectUserId: user.id });
    setBusy(false);
    if (r.ok) {
      setError(null);
      onVerified();
    } else if (r.error === 'WRONG_ACCOUNT') router.replace('/login');
    else setError(authErrorText(r.error));
  };

  const card = (
    <>
      {error ? <ErrorText>{error}</ErrorText> : null}
      <Card>
        {canUseGoogle ? (
          <>
            <GoogleButton onPress={() => void reauthWithGoogle()} loading={busy} />
            <OrDivider />
          </>
        ) : null}
        {user?.email ? (
          otp.sent ? (
            <>
              <Body muted>{authStrings.codeSentTo(otp.email)}</Body>
              <OtpInput
                label={authStrings.code}
                value={otp.code}
                onChange={otp.setCode}
                invalid={!!otp.error}
              />
              {otp.error ? <ErrorText>{otp.error}</ErrorText> : null}
              <Button
                label={
                  otp.cooldown > 0
                    ? authStrings.resendIn(formatCooldown(otp.cooldown))
                    : authStrings.resend
                }
                variant="ghost"
                disabled={otp.cooldown > 0}
                onPress={otp.resend}
              />
            </>
          ) : (
            <>
              <Body>{mailTo(user.email)}</Body>
              {otp.error ? <ErrorText>{otp.error}</ErrorText> : null}
            </>
          )
        ) : null}
      </Card>
    </>
  );

  const bar = user?.email ? (
    <BottomBar>
      {otp.sent ? (
        <Button size="lg" label={authStrings.verify} loading={otp.busy} onPress={() => otp.verify()} />
      ) : (
        <Button size="lg" label={authStrings.sendCode} loading={otp.busy} onPress={otp.send} />
      )}
    </BottomBar>
  ) : undefined;

  /** Cho lần xác nhận lại tiếp theo: quên mã cũ, quay về bước gửi mã. */
  const reset = () => {
    otp.changeEmail();
    setError(null);
  };

  return { card, bar, reset };
}
