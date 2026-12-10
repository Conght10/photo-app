import { useState } from 'react';
import { Button } from '@/ui/Button';
import { Body } from '@/ui/Text';
import { TextField } from '@/ui/TextField';
import { emailSchema, mockVerifyOtp, otpSchema } from './otp';
import { authStrings as s } from './strings';

type Props = {
  /** Đã biết email (xác thực lại) → bỏ qua bước nhập email. */
  fixedEmail?: string;
  onVerified: () => void;
};

/** Đăng nhập/xác thực lại bằng mã OTP qua email (M1, BR-12). */
export function EmailOtpFlow({ fixedEmail, onVerified }: Props) {
  const [email, setEmail] = useState(fixedEmail ?? '');
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);

  const send = () => {
    const parsed = emailSchema.safeParse(email);
    if (!parsed.success) {
      setError(s.emailInvalid);
      return;
    }
    setEmail(parsed.data);
    setError(null);
    setSent(true);
  };

  const verify = () => {
    if (!otpSchema.safeParse(code).success) {
      setError(s.codeInvalid);
      return;
    }
    if (!mockVerifyOtp(code)) {
      setError(s.codeRejected);
      return;
    }
    setError(null);
    onVerified();
  };

  if (!sent) {
    return (
      <>
        {fixedEmail ? null : (
          <TextField
            label={s.email}
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            error={error}
          />
        )}
        <Button label={s.sendCode} onPress={send} />
      </>
    );
  }

  return (
    <>
      <Body muted>{s.codeSentTo(email)}</Body>
      <TextField
        label={s.code}
        value={code}
        onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 6))}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        maxLength={6}
        error={error}
      />
      <Button label={s.verify} onPress={verify} />
      <Button label={s.resend} variant="ghost" onPress={() => setCode('')} />
      {fixedEmail ? null : (
        <Button label={s.changeEmail} variant="ghost" onPress={() => setSent(false)} />
      )}
    </>
  );
}
