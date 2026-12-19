import { useEffect, useState } from 'react';
import { router } from 'expo-router';
import { useProfile } from '@/data/store';
import { Alert, Image, StyleSheet, Text, TextInput, View } from 'react-native';
import { verificationRepo } from '@/data/verification-repository';
import type { Verification } from '@/data/verification-types';
import type { MediaResult } from '@/data/media-result';
import { verificationViewOf } from '@/data/verification-view';
import { pickPhotos } from '@/features/portfolio/prepare-photo';
import { Banner } from '@/ui/Banner';
import { Button } from '@/ui/Button';
import { ContentStatusChip, type ContentStatus } from '@/ui/ContentStatusChip';
import { ProgressBar } from '@/ui/ProgressBar';
import { Screen } from '@/ui/Screen';
import { color, radius, spacing, text } from '@/ui/tokens';
import { verificationStrings as s } from '@/features/settings/verification-strings';

/** Trạng thái màn → chip nội dung (docs/20 §2.42); mã hết hạn khi hồ sơ còn `draft` cũng hiện "Hồ sơ hết hạn". */
const CHIP: Record<ReturnType<typeof verificationViewOf>['state'], ContentStatus> = {
  unstarted: 'not_started', draft: 'draft', pending: 'pending', verified: 'verified', resubmit: 'resubmit', expired: 'expired',
};

/** Câu lỗi theo mã server (`codes[0]` / `detail`) → chuỗi; không có → câu chung. */
const failText = (r: { error: string; detail?: string | undefined; codes?: string[] | undefined; }): string =>
  r.detail === 'NOT_IMPLEMENTED' ? s.notImplemented : s.errors[r.codes?.[0] ?? r.detail ?? r.error] ?? s.failed;

const initial: Verification = { id: null, status: 'not_started', rejectCode: null, declaredName: '', docFrontPath: null, selfiePath: null, verificationCode: null, codeExpiresAt: null, transferClaimed: false };

export function VerificationScreen() {
  const profile = useProfile();
  const [item, setItem] = useState(initial);
  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [docUri, setDocUri] = useState<string | null>(null);
  const [selfieUri, setSelfieUri] = useState<string | null>(null);
  const load = async () => { const result = await verificationRepo().get(); if (result.ok) setItem(result.value); };
  useEffect(() => { void load(); }, []);
  const act = async (run: () => Promise<MediaResult<unknown>>) => {
    setBusy(true); const result = await run(); setBusy(false);
    if (!result.ok) { Alert.alert(s.alertTitle, failText(result)); return false; }
    await load(); return true;
  };
  const begin = async () => { if (await act(() => verificationRepo().start())) setStep(1); };
  const upload = async (kind: 'doc_front' | 'selfie') => {
    const [asset] = await pickPhotos({ multiple: false, limit: 1 }); const id = item.id;
    if (!asset || !id) return;
    setBusy(true); const result = await verificationRepo().uploadDocument(id, kind, asset); setBusy(false);
    if (!result.ok) { Alert.alert(s.alertTitle, result.error === 'ALREADY_EXISTS' ? s.alreadyUploaded : failText(result)); return; }
    if (kind === 'doc_front') setDocUri(asset.uri); else setSelfieUri(asset.uri);
    await load();
  };
  // Server chỉ trả mã/hạn khi còn hiệu lực: draft mà không có hạn = mã đã hết.
  const expired = item.status === 'draft' && (item.codeExpiresAt ? Date.parse(item.codeExpiresAt) <= Date.now() : true);
  const send = async () => { const id = item.id; if (!id) return; if (await act(() => verificationRepo().submit(id, name))) setStep(0); };
  const cancel = () => Alert.alert(s.exitTitle, s.exitBody, [
    { text: s.stay, style: 'cancel' },
    { text: s.exit, style: 'destructive', onPress: () => { const id = item.id; if (id) void act(() => verificationRepo().cancel(id)).then((ok) => ok && setStep(0)); } },
  ]);
  const view = verificationViewOf(item.status);
  const uploadLabel = (uri: string | null, path: string | null) => uri || path ? s.chooseAgain : s.pick;
  return <Screen back eyebrow={s.eyebrow} title={s.title} subtitle={s.intro}>
    {step === 0 ? <View style={styles.stack}>
      {item.status === 'not_started' ? <><Text style={text.sectionLabel}>{s.step(0)}</Text><ProgressBar variant="step" percent={33} accessibilityLabel={s.title} /></> : null}
      <ContentStatusChip status={expired ? 'expired' : CHIP[view.state]} />
      {item.status === 'pending' ? <Banner tone="info" text={s.pending} /> : null}
      {item.status === 'approved' ? <Banner tone="neutral" text={s.approved} /> : null}
      {item.status === 'rejected' ? <Banner tone="warning" text={s.rejected(item.rejectCode ? s.reasons[item.rejectCode] ?? s.unknownReason : s.unknownReason)} /> : null}
      {item.status === 'needs_recheck' ? <Banner tone="warning" text={s.needsRecheck} /> : null}
      {item.status === 'revoked' ? <Banner tone="warning" text={s.revoked} /> : null}
      {item.status === 'expired' ? <Banner tone="warning" text={s.expired} /> : null}
      {view.action && item.status === 'not_started' && !profile.bank ? <Button label={s.noBank} onPress={() => router.push('/bank-account')} /> : null}
      {view.action && !(item.status === 'draft' && expired) && (item.status === 'draft' || Boolean(profile.bank)) ? <Button label={item.status === 'draft' ? s.continue : s.start} onPress={() => item.status === 'draft' ? setStep(item.docFrontPath ? 2 : 1) : void begin()} /> : null}
      {item.status === 'draft' && expired ? <Banner tone="danger" text={s.expiredCode} /> : null}
      {item.status === 'draft' && !expired && item.verificationCode ? <Banner tone="info" text={s.code(item.verificationCode) + '. ' + s.codeExpiry} /> : null}
      {item.status === 'pending' && !item.transferClaimed ? <View style={styles.panel}><Text style={text.body}>{s.transferHint}</Text><Button label={s.transfer} variant="secondary" onPress={() => { const id = item.id; if (id) void act(() => verificationRepo().markTransfer(id)); }} /></View> : null}
      {item.status === 'draft' ? <Button label={s.cancel} variant="dangerText" onPress={cancel} /> : null}
    </View> : <View style={styles.stack}>
      <Text style={text.sectionLabel}>{s.step(step)}</Text>
      <ProgressBar variant="step" percent={step === 1 ? 67 : 100} accessibilityLabel={s.title} />
      {step === 1 ? <>
        <Text style={text.cardTitle}>{s.docTitle}</Text><Text style={text.body}>{s.docHint}</Text>
        <Button label={uploadLabel(docUri, item.docFrontPath)} variant="secondary" onPress={() => void upload('doc_front')} />
        {docUri ? <Image source={{ uri: docUri }} style={styles.preview} /> : null}
        <Button label={s.next} disabled={!docUri && !item.docFrontPath} onPress={() => setStep(2)} />
      </> : null}
      {step === 2 ? <>
        <Text style={text.cardTitle}>{s.selfieTitle}</Text><Text style={text.body}>{s.selfieHint}</Text>
        {item.verificationCode ? <Banner tone="info" text={s.code(item.verificationCode)} /> : null}
        <Button label={uploadLabel(selfieUri, item.selfiePath)} variant="secondary" onPress={() => void upload('selfie')} />
        {selfieUri ? <Image source={{ uri: selfieUri }} style={styles.preview} /> : null}
        <TextInput value={name} onChangeText={setName} placeholder={s.name} accessibilityLabel={s.name} style={styles.input} />
        <Button label={s.send} disabled={(!selfieUri && !item.selfiePath) || !name.trim() || expired} loading={busy} onPress={() => void send()} />
      </> : null}
      <Button label={s.backStep} variant="ghost" onPress={() => setStep(step === 1 ? 0 : 1)} />
      <Button label={s.cancel} variant="dangerText" onPress={cancel} />
    </View>}
  </Screen>;
}
const styles = StyleSheet.create({ stack: { gap: spacing[4] }, panel: { gap: spacing[3], padding: spacing[4], borderRadius: radius.card, backgroundColor: color.secondary }, preview: { width: '100%', height: 200, borderRadius: radius.card }, input: { minHeight: 52, borderRadius: radius.inner, paddingHorizontal: spacing[4], backgroundColor: color.white, ...text.body } });
