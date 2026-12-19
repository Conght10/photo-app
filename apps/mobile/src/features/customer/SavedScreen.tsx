// UI: K6 — Đã lưu (T1). Chỉ trạng thái trống: lưu thợ làm ở bước P5 (docs/28 §9, F `saved_and_reviews`).
import { EmptyState } from '@/ui/EmptyState';
import { HeartIcon } from '@/ui/icons';
import { Screen } from '@/ui/Screen';
import { color } from '@/ui/tokens';
import { SignedOutState } from './SignedOutState';
import { useCustomerAccess } from './use-customer-access';
import { customerScreenStrings } from './strings';

const s = customerScreenStrings.saved;

export function SavedScreen() {
  const signedIn = !useCustomerAccess().out;
  const icon = <HeartIcon size={32} color={color.neutral[600]} />;
  return (
    <Screen inTabs eyebrow={s.eyebrow} title={s.title}>
      {signedIn ? (
        <EmptyState icon={icon} text={s.empty} />
      ) : (
        <SignedOutState text={s.signedOut} reason="saved" returnTo="/saved" icon={icon} />
      )}
    </Screen>
  );
}
