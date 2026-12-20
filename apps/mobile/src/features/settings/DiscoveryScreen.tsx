import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ownerStore, useStoreStatus } from '@/data/store';
import type { OwnerData } from '@/data/types';
import { Banner } from '@/ui/Banner';
import { ChecklistRow } from '@/ui/ChecklistRow';
import { Card } from '@/ui/Card';
import { ErrorState, Skeleton } from '@/ui/QueryView';
import { Screen } from '@/ui/Screen';
import { Switch } from '@/ui/Switch';
import { Body } from '@/ui/Text';
import { commonStrings } from '@/ui/strings';
import { discoveryStrings as s } from './discovery-strings';

export function DiscoveryScreen() {
  const status = useStoreStatus();
  const [data, setData] = useState<OwnerData['discovery'] | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { void ownerStore.getDiscoveryStatus().then((r) => { if (r.ok) setData(r.value); }); }, []);
  if (status === 'loading' || status === 'idle') return <Screen back eyebrow={commonStrings.tabs.settings} title={s.title}><Skeleton /></Screen>;
  if (status === 'error' || !data) return <Screen back eyebrow={commonStrings.tabs.settings} title={s.title}><ErrorState onRetry={() => void ownerStore.getDiscoveryStatus().then((r) => { if (r.ok) setData(r.value); })} /></Screen>;
  const save = async (enabled: boolean) => { setBusy(true); setFailed(false); const r = await ownerStore.setDiscovery(enabled); setBusy(false); if (r.ok) setData(r.value); else setFailed(true); };
  const routes: Record<string, string> = { PROFILE_INCOMPLETE: '/public-profile', SAMPLES_MIN: '/portfolio', PACKAGE_ACTIVE: '/owner-packages', PACKAGE_INCLUSIONS: '/owner-packages', BANK_SET: '/bank-account', VERIFIED: '/verification', REGION_SET: '/public-profile', CATEGORY_SET: '/owner-packages' };
  return <Screen back eyebrow={commonStrings.tabs.settings} title={s.title}>
    {failed ? <Banner tone="danger" text={commonStrings.repoErrors.NETWORK} /> : null}
    <Card><Body muted>{s.description}</Body><Switch label={data.isListed ? s.enabled : data.state === 'paused' ? s.paused : s.off} value={data.enabled} disabled={busy || data.state === 'suspended'} onValueChange={(v) => void save(v)} />{data.state === 'suspended' ? <Body muted>{s.locked}</Body> : null}</Card>
    {data.blockedReasons.length ? <Card><Body>{s.remaining(data.blockedReasons.length)}</Body>{data.blockedReasons.map((code) => { const target = routes[code]; return <ChecklistRow key={code} label={s.blockers[code] ?? code} done={false} {...(target ? { onPress: () => router.push(target) } : {})} />; })}</Card> : null}
  </Screen>;
}
