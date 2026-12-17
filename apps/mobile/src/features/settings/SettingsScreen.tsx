// UI: M9
import { findBank } from '@shotbook/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';
import { auth } from '@/data/auth';
import { pushDevice } from '@/data/push';
import { ownerStore, useProfile } from '@/data/store';
import { Banner } from '@/ui/Banner';
import { ListGroup, ListRow } from '@/ui/ListRow';
import { Screen } from '@/ui/Screen';
import { commonStrings } from '@/ui/strings';
import { settingsStrings as s } from './strings';

export function SettingsScreen() {
  const profile = useProfile();
  const [notice, setNotice] = useState<string | null>(null);
  const bank = profile.bank ? findBank(profile.bank.bin) : undefined;
  const later = () => setNotice(s.notWiredYet);

  return (
    <Screen
      inTabs
      {...(profile.displayName ? { eyebrow: profile.displayName } : {})}
      title={commonStrings.tabs.settings}
    >
      {notice ? <Banner tone="info" text={notice} /> : null}
      <ListGroup title={s.groupBookingPage}>
        <ListRow
          label={s.profile}
          value={`${profile.appUrl.replace(/^https?:\/\//, '')}/${profile.slug}`}
          onPress={later}
        />
        <ListRow label={s.share} onPress={() => router.push('/share')} />
        <ListRow label={s.packages} onPress={() => router.push('/owner-packages')} />
        <ListRow label={s.availability} onPress={() => router.push('/owner-availability')} />
        <ListRow label={s.bookingRules} value={s.bookingRulesValue} onPress={later} />
      </ListGroup>
      <ListGroup title={s.groupMoney}>
        <ListRow
          label={s.deposit}
          value={
            profile.bank && bank
              ? s.depositValue(bank.shortName, profile.bank.accountLast4)
              : s.depositMissing
          }
          warn={!profile.bank}
          onPress={() => router.push('/bank-account')}
        />
        <ListRow label={s.plan} onPress={later} />
      </ListGroup>
      <ListGroup title={s.groupApp}>
        <ListRow
          label={s.notifications}
          value={profile.pushEnabled ? s.notificationsOn : s.notificationsOff}
          warn={!profile.pushEnabled}
          onPress={() => void pushDevice.enable().then((r) => setNotice(s.push[r]))}
        />
        <ListRow label={s.security} value={s.securityValue} onPress={later} />
        <ListRow label={s.legal} onPress={later} />
      </ListGroup>
      <ListGroup>
        <ListRow
          label={s.signOut}
          onPress={() => {
            // Gỡ token của máy này trước, khi phiên còn hiệu lực (RLS cần auth.uid()).
            void pushDevice
              .release()
              .then(() => auth.signOut())
              .then(() => {
                ownerStore.clear();
                router.replace('/login');
              });
          }}
        />
      </ListGroup>
      {/* Mục nguy hiểm tách nhóm riêng, cuối trang (docs/19 §2) */}
      <ListGroup>
        <ListRow
          label={s.deleteAccount}
          danger
          onPress={() =>
            Alert.alert(s.deleteTitle, s.deleteBody, [
              { text: commonStrings.cancel, style: 'cancel' },
              { text: s.deleteConfirm, style: 'destructive', onPress: later },
            ])
          }
        />
      </ListGroup>
    </Screen>
  );
}
