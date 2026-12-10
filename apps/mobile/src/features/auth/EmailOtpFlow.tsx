import { Button } from '@/ui/Button';
import { OtpInput } from '@/ui/OtpInput';
import { Body, ErrorText } from '@/ui/Text';
import { TextField } from '@/ui/TextField';
import { authStrings as s } from './strings';
import { formatCooldown, useEmailOtp } from './use-email-otp';

type Props = {
  /** Đã biết email (xác thực lại) → bỏ qua bước nhập email. */
  fixedEmail?: string;
  /** BR-12: mã phải đăng nhập lại đúng người này. */
  expectUserId?: string;
  onVerified: () => void;
};

/** Xác thực lại bằng mã OTP qua email (BR-12) — gọn, đặt trong màn khác. Đăng nhập dùng LoginScreen. */
export function EmailOtpFlow({ fixedEmail, expectUserId, onVerified }: Props) {
  const otp = useEmailOtp({ fixedEmail, expectUserId, onVerified });

  if (!otp.sent) {
    return (
      <>
        {fixedEmail ? null : (
          <TextField
            label={s.email}
            value={otp.email}
            onChangeText={otp.setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            error={otp.error}
          />
        )}
        {fixedEmail && otp.error ? <ErrorText>{otp.error}</ErrorText> : null}
        <Button label={s.sendCode} onPress={otp.send} loading={otp.busy} />
      </>
    );
  }

  return (
    <>
      <Body muted>{s.codeSentTo(otp.email)}</Body>
      <OtpInput label={s.code} value={otp.code} onChange={otp.setCode} invalid={!!otp.error} />
      {otp.error ? <ErrorText>{otp.error}</ErrorText> : null}
      <Button label={s.verify} onPress={() => otp.verify()} loading={otp.busy} />
      <Button
        label={otp.cooldown > 0 ? s.resendIn(formatCooldown(otp.cooldown)) : s.resend}
        variant="ghost"
        disabled={otp.cooldown > 0}
        onPress={otp.resend}
      />
      {fixedEmail ? null : (
        <Button label={s.changeEmail} variant="ghost" onPress={otp.changeEmail} />
      )}
    </>
  );
}
