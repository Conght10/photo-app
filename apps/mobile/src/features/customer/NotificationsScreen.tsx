// UI: K12 — thông báo (T5). Hai công tắc ghi thẳng `customer_profiles` (không RPC, docs/28 §5.3).
import { customerMe } from '@/data/customer-me-store';
import { Banner } from '@/ui/Banner';
import { Button } from '@/ui/Button';
import { ListGroup, ListRow } from '@/ui/ListRow';
import { QueryView } from '@/ui/QueryView';
import { Screen } from '@/ui/Screen';
import { SignedOutState } from './SignedOutState';
import { Body } from '@/ui/Text';
import { useToast } from '@/ui/Toast';
import type { ProfilePatch } from '@/data/customer-types';
import { customerScreenStrings } from './strings';
import { useCustomerAccess } from './use-customer-access';
import { usePushPermission } from './use-push-permission';

const s = customerScreenStrings.notifications;

export function NotificationsScreen() {
  const toast = useToast();
  const { out, meState } = useCustomerAccess();
  const signedIn = !out;
  const push = usePushPermission();
  const me = meState.me;

  const set = (patch: ProfilePatch) =>
    void customerMe.update(patch).then((r) => {
      if (!r.ok) toast.show(s.saveFailed);
    });

  return (
    <Screen back eyebrow={s.eyebrow} title={s.title}>
      {!signedIn ? (
        <SignedOutState text={s.signedOut} reason="account" returnTo="/notifications" />
      ) : (
        <QueryView
          state={
            me
              ? { status: 'success', data: me }
              : meState.status === 'error'
                ? { status: 'error' }
                : { status: 'loading' }
          }
          onRetry={() => void customerMe.refresh()}
        >
          {(profile) => (
            <>
              {push.view === 'ask' ? <Banner tone="info" text={s.askBanner} /> : null}
              {push.view === 'ask' ? <Button label={s.askAction} onPress={push.enable} /> : null}
              {push.view === 'blocked' ? (
                <>
                  <Banner tone="warning" text={s.blockedBanner} />
                  <Button variant="secondary" label={s.blockedAction} onPress={push.openSettings} />
                </>
              ) : null}
              {push.view === 'unsupported' ? (
                <Banner tone="neutral" text={s.unsupportedBanner} />
              ) : null}
              {push.failed ? <Banner tone="danger" text={s.errorBanner} /> : null}
              <ListGroup title={s.groupBookings}>
                <ListRow
                  label={s.reminders}
                  switchValue={profile.notifyShootReminders}
                  onSwitchChange={(v) => set({ notifyShootReminders: v })}
                />
                <ListRow
                  label={s.reviewPrompts}
                  switchValue={profile.notifyReviewPrompts}
                  onSwitchChange={(v) => set({ notifyReviewPrompts: v })}
                />
              </ListGroup>
              <Body muted>{s.alwaysOn}</Body>
            </>
          )}
        </QueryView>
      )}
    </Screen>
  );
}
