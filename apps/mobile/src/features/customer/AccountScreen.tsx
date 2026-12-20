// UI: K10 — tài khoản (T1 gốc tab + nhóm T5). Chưa đăng nhập → trạng thái riêng ngay trong tab.
import { formatPhoneVn } from '@shotbook/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { customerMe } from '@/data/customer-me-store';
import { Avatar } from '@/ui/Avatar';
import { Card } from '@/ui/Card';
import { UserIcon } from '@/ui/icons';
import { ListGroup, ListRow } from '@/ui/ListRow';
import { QueryView } from '@/ui/QueryView';
import { Screen } from '@/ui/Screen';
import { Tag } from '@/ui/Tag';
import { useToast } from '@/ui/Toast';
import { color, spacing, text } from '@/ui/tokens';
import { leaveCustomerSession } from './leave-customer-session';
import { ProfileEditSheet } from './ProfileEditSheet';
import { SignedOutState } from './SignedOutState';
import { TierSheet } from './TierSheet';
import { useCustomerAccess } from './use-customer-access';
import { usePushPermission } from './use-push-permission';
import { useModeSwitch } from './use-mode-switch';
import { customerScreenStrings } from './strings';
import { discoveryStrings } from './discovery-strings';

const a = customerScreenStrings.account;

export function AccountScreen() {
  const toast = useToast();
  const { out, meState } = useCustomerAccess();
  const signedIn = !out;
  const push = usePushPermission();
  const mode = useModeSwitch();
  const [editing, setEditing] = useState(false);
  const [tierOpen, setTierOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const me = meState.me;

  const signOut = async () => {
    await leaveCustomerSession();
    toast.show(a.signedOutToast);
  };

  return (
    <Screen inTabs eyebrow={a.eyebrow} title={a.title}>
      {signedIn ? (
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
              <Card>
                <View style={styles.head}>
                  <Avatar name={profile.displayName} size={56} />
                  <View style={styles.headTexts}>
                    <Text style={text.cardTitle}>{profile.displayName}</Text>
                    {profile.email ? (
                      <Text style={[text.secondary, styles.muted]}>{profile.email}</Text>
                    ) : null}
                  </View>
                </View>
              </Card>
              <ListGroup title={a.groupInfo}>
                <ListRow
                  label={a.name}
                  value={profile.displayName}
                  onPress={() => setEditing(true)}
                />
                <ListRow
                  label={a.phone}
                  value={profile.phone ? formatPhoneVn(profile.phone) : a.phoneEmpty}
                  warn={!profile.phone}
                  onPress={() => setEditing(true)}
                />
              </ListGroup>
              <ListGroup title={a.groupTier}>
                <ListRow
                  label={a.tier}
                  value={a.tierDone(profile.trust.completedCount)}
                  trailing={<Tag label={a.tierNames[profile.trust.level]} />}
                  onPress={() => setTierOpen(true)}
                />
              </ListGroup>
              <ListGroup title={a.groupNotify}>
                <ListRow
                  label={a.notifications}
                  value={push.view === 'on' ? a.notifyOn : a.notifyOff}
                  warn={push.view !== 'on'}
                  onPress={() => router.push('/notifications')}
                />
              </ListGroup>
              <ListGroup title={a.groupMode}>
                <ListRow label={a.toOwner} onPress={() => mode.request('owner')} />
              </ListGroup>
              <ListGroup title={discoveryStrings.data.group}>
                <ListRow
                  label={discoveryStrings.data.export}
                  onPress={() => router.push('/export-data')}
                />
                <ListRow
                  label={discoveryStrings.data.delete}
                  danger
                  onPress={() => router.push('/delete-account')}
                />
              </ListGroup>
              <ListGroup>
                <ListRow label={a.signOut} onPress={() => void signOut()} />
              </ListGroup>
              <ProfileEditSheet
                key={String(editing)}
                visible={editing}
                me={profile}
                busy={saving}
                onClose={() => setEditing(false)}
                onSave={(value) => {
                  setSaving(true);
                  void customerMe.update(value).then((r) => {
                    setSaving(false);
                    if (r.ok) setEditing(false);
                    else toast.show(a.saveFailed);
                  });
                }}
              />
              <TierSheet
                visible={tierOpen}
                trust={profile.trust}
                onClose={() => setTierOpen(false)}
              />
            </>
          )}
        </QueryView>
      ) : (
        <>
          <SignedOutState
            text={a.signedOut}
            reason="account"
            returnTo="/account"
            icon={<UserIcon size={32} color={color.neutral[600]} />}
          />
          <ListGroup title={a.groupMode}>
            <ListRow label={a.toOwner} onPress={() => mode.request('owner')} />
          </ListGroup>
        </>
      )}
      {mode.dialog}
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing[3] },
  headTexts: { flex: 1, gap: 2 },
  muted: { color: color.neutral[600] },
});
