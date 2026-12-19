import { router } from 'expo-router';
import { Button } from '@/ui/Button';
import { EmptyState } from '@/ui/EmptyState';
import { signInHref, type SignInReason } from '@/lib/sign-in-gate';
import { customerScreenStrings } from './strings';

/** Trạng thái "chưa đăng nhập" ngay trong tab (docs/20 §3.4, D11): icon + câu nói lợi ích + nút. Không tự mở hộp đăng nhập. */
export function SignedOutState({
  text,
  reason,
  returnTo,
  icon,
}: {
  text: string;
  reason: SignInReason;
  returnTo: string;
  icon?: React.ReactNode;
}) {
  return (
    <EmptyState
      text={text}
      {...(icon ? { icon } : {})}
      action={
        <Button
          label={customerScreenStrings.generic.signIn}
          onPress={() => router.push(signInHref(reason, returnTo))}
        />
      }
    />
  );
}
