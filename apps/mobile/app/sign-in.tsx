import { useLocalSearchParams } from 'expo-router';
import { SignInScreen } from '@/features/customer/SignInScreen';
import { isSignInReason, safeReturnTo } from '@/lib/sign-in-gate';

export default function SignInRoute() {
  const params = useLocalSearchParams<{ reason?: string; returnTo?: string }>();
  const reason = isSignInReason(params.reason) ? params.reason : 'account';
  return <SignInScreen reason={reason} returnTo={safeReturnTo(params.returnTo)} />;
}
