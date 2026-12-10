// UI: M9
import { findBank } from '@shotbook/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, View } from 'react-native';
import { useProfile } from '@/mocks/store';
import { Banner } from '@/ui/Banner';
import { ListRow } from '@/ui/ListRow';
import { Screen } from '@/ui/Screen';
import { commonStrings } from '@/ui/strings';
import { settingsStrings as s } from './strings';

import { Title } from '@/ui/Text';
export function SettingsScreen() {
  const profile = useProfile();
  const [notice, setNotice] = useState<string | null>(null);
  const bank = profile.bank ? findBank(profile.bank.bin) : undefined;
  const later = () => setNotice(s.notWiredYet);

  return (
    <Screen inTabs>
      <Title>{commonStrings.tabs.settings}</Title>
      {notice ? <Banner tone="info" text={notice} /> : null}
      <View>
        <ListRow
          label={s.profile}
          value={`${profile.appUrl.replace(/^https?:\/\//, '')}/${profile.slug}`}
          onPress={later}
        />
        <ListRow label={s.share} onPress={() => router.push('/share')} />
        <ListRow label={s.packages} onPress={later} />
        <ListRow label={s.availability} onPress={later} />
        <ListRow label={s.bookingRules} value={s.bookingRulesValue} onPress={later} />
        <ListRow
          label={s.deposit}
          value={
            profile.bank && bank
              ? s.depositValue(bank.shortName, profile.bank.accountLast4)
              : s.depositMissing
          }
          onPress={() => router.push('/bank-account')}
        />
        <ListRow
          label={s.notifications}
          value={profile.pushEnabled ? s.notificationsOn : s.notificationsOff}
          onPress={later}
        />
        <ListRow label={s.plan} value={s.planValue(profile.plan)} onPress={later} />
        <ListRow label={s.security} value={s.securityValue} onPress={later} />
        <ListRow label={s.legal} onPress={later} />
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
      </View>
    </Screen>
  );
}
