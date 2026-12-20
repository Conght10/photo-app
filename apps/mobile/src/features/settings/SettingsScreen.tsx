import { findBank } from '@shotbook/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { pushDevice } from '@/data/push';
import { ownerStore, useDiscovery, useProfile } from '@/data/store';
import { ModeRow } from '@/features/customer/ModeRow';
import { appUrl, customerModeEnabled } from '@/lib/env';
import { formatHoldTime, DEFAULT_HOLD_HOURS } from '@/lib/datetime';
import { ConfirmDialog } from '@/ui/ConfirmDialog';
import { ChecklistRow } from '@/ui/ChecklistRow';
import { ListGroup, ListRow } from '@/ui/ListRow';
import { Screen } from '@/ui/Screen';
import { useToast } from '@/ui/Toast';
import { commonStrings } from '@/ui/strings';
import { publicProfileEntryStrings as pe } from './public-profile-strings';
import { accountStrings as a } from './account-strings';
import { slugStrings } from './slug-strings';
import { leaveSession } from './sign-out';
import { settingsStrings as s } from './strings';
import { verificationStrings as v } from './verification-strings';
import { ownerReviewStrings as rv } from './owner-reviews-strings';

export function SettingsScreen() {
  const profile = useProfile();
  const discovery = useDiscovery();
  const toast = useToast();
  const bank = profile.bank ? findBank(profile.bank.bin) : undefined;
  const [confirmAll, setConfirmAll] = useState(false);
  const [busy, setBusy] = useState(false);

  const signOutEverywhere = async () => {
    setBusy(true);
    try {
      await leaveSession('global');
    } catch {
      toast.show(a.signOutAllFailed);
    }
    setBusy(false);
    setConfirmAll(false);
  };

  return (
    <Screen inTabs title={commonStrings.tabs.settings}>
      <ListGroup title={pe.group}>
        <ListRow label={pe.profile} value={pe.profileValue} onPress={() => router.push('/public-profile')} />
        <ListRow label={pe.portfolio} onPress={() => router.push('/portfolio')} />
        <ListRow label={v.title} onPress={() => router.push('/verification')} />
        <ListRow label={rv.title} onPress={() => router.push('/owner-reviews')} />
      </ListGroup>
      <ListGroup title={s.groupBookingPage}>
        <ChecklistRow label={s.discovery} done={discovery?.isListed === true} onPress={() => router.push('/discovery')} />
        <ListRow label={s.share} onPress={() => router.push('/share')} />
        <ListRow
          label={slugStrings.rowLabel}
          value={`${appUrl().replace(/^https?:\/\//, '')}/${profile.slug}`}
          onPress={() => router.push('/change-slug')}
        />
        <ListRow label={s.packages} onPress={() => router.push('/owner-packages')} />
        <ListRow label={s.availability} onPress={() => router.push('/owner-availability')} />
        <ListRow label={s.bookingRules} value={s.bookingRulesValue(formatHoldTime(DEFAULT_HOLD_HOURS))} />
        <ListRow label={s.trustedDirect} value={s.trustedDirectHint} switchValue={profile.allowTrustedDirect !== false} onSwitchChange={(enabled) => void ownerStore.setTrustedDirect(enabled).then((r) => { if (!r.ok) toast.show(s.notifyPrefError); })} />
      </ListGroup>
      <ListGroup title={s.groupMoney}>
        <ListRow
          label={s.deposit}
          value={profile.bank && bank ? s.depositValue(bank.shortName, profile.bank.accountLast4) : s.depositMissing}
          warn={!profile.bank}
          onPress={() => router.push('/bank-account')}
        />
      </ListGroup>
      <ListGroup title={s.groupApp}>
        <ListRow
          label={s.notifications}
          value={profile.pushEnabled ? s.notificationsOn : s.notificationsOff}
          warn={!profile.pushEnabled}
          onPress={() => void pushDevice.enable().then((r) => toast.show(s.push[r]))}
        />
        {/* "Có đánh giá mới" (notify_new_reviews) chưa có công tắc: đánh giá chưa phát hành (ADR-025) — mục chưa có tính năng thì ẩn. */}
        <ListRow
          label={s.notifyTomorrow}
          value={s.notifyTomorrowValue}
          switchValue={profile.notifyTomorrow}
          onSwitchChange={(next) =>
            void ownerStore.setNotifyPrefs({ notifyTomorrow: next }).then((r) => {
              if (!r.ok) toast.show(s.notifyPrefError);
            })
          }
        />
      </ListGroup>
      {customerModeEnabled ? <ModeRow /> : null}
      <ListGroup title={a.groupSecurity}>
        <ListRow label={a.signOutAll} value={a.signOutAllValue} onPress={() => setConfirmAll(true)} />
      </ListGroup>
      <ListGroup>
        <ListRow label={s.signOut} onPress={() => void leaveSession()} />
        <ListRow label={a.deleteAccount} danger onPress={() => router.push('/delete-account')} />
      </ListGroup>
      <ConfirmDialog
        visible={confirmAll}
        title={a.signOutAllTitle}
        body={a.signOutAllBody}
        confirmLabel={a.signOutAllYes}
        cancelLabel={a.signOutAllKeep}
        tone="danger"
        loading={busy}
        onConfirm={() => void signOutEverywhere()}
        onCancel={() => setConfirmAll(false)}
      />
    </Screen>
  );
}
