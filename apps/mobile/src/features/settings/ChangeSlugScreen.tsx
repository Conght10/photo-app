// UI: M9 › Link đặt lịch (T3) — BF-12. Kiểm tra link trực tiếp như lúc thiết lập; server giữ luật 30 ngày/lần.
import { slugCooldownDaysLeft } from '@shotbook/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { ownerStore, useProfile } from '@/data/store';
import { useSlugStatus } from '@/features/onboarding/use-slug-status';
import { appUrl } from '@/lib/env';
import { Banner } from '@/ui/Banner';
import { BOTTOM_BAR_SUMMARY_CLEARANCE, BottomBar } from '@/ui/BottomBar';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { ConfirmDialog } from '@/ui/ConfirmDialog';
import { Screen } from '@/ui/Screen';
import { commonStrings } from '@/ui/strings';
import { Body, SectionHeader } from '@/ui/Text';
import { TextField } from '@/ui/TextField';
import { useToast } from '@/ui/Toast';
import { color, fonts, spacing, text } from '@/ui/tokens';
import { slugStrings as s } from './slug-strings';

export function ChangeSlugScreen({ nowMs = Date.now() }: { nowMs?: number }) {
  const profile = useProfile();
  const toast = useToast();
  const host = appUrl().replace(/^https?:\/\//, '');
  const [slug, setSlug] = useState(profile.slug);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const status = useSlugStatus(slug);
  const daysLeft = slugCooldownDaysLeft(profile.slugChangedAt, nowMs);
  const unchanged = slug === profile.slug;
  const canSave = status === 'ok' && !unchanged && daysLeft === 0;

  const save = async () => {
    setBusy(true);
    setError(null);
    // RPC owner_change_slug: server kiểm 30 ngày/lần, slug cấm/trùng, rồi giữ slug cũ để chuyển hướng 90 ngày.
    const r = await ownerStore.changeSlug(slug);
    setBusy(false);
    setConfirm(false);
    if (!r.ok) {
      setError(r.error === 'SLUG_UNAVAILABLE' ? s.taken : commonStrings.repoErrors[r.error]);
      return;
    }
    toast.show(s.saved);
    router.back();
  };

  const statusText = unchanged
    ? s.same
    : status === 'ok'
      ? `✓ ${s.available}`
      : status === 'taken'
        ? `✕ ${s.taken}`
        : status === 'checking'
          ? s.checking
          : status === 'invalid'
            ? s.invalid
            : null;

  return (
    <Screen
      back
      eyebrow={commonStrings.tabs.settings}
      title={s.title}
      bottomBarClearance={BOTTOM_BAR_SUMMARY_CLEARANCE}
      bottomBar={
        <BottomBar summary={canSave ? `${host}/${slug}` : s.summaryIncomplete} muted={!canSave}>
          <Button size="lg" label={s.save} disabled={!canSave} onPress={() => setConfirm(true)} />
        </BottomBar>
      }
    >
      {daysLeft > 0 ? <Banner tone="warning" text={s.cooldown(daysLeft)} /> : <Banner tone="info" text={s.info} />}
      {error ? <Banner tone="danger" text={error} /> : null}
      <Card>
        <SectionHeader>{s.current}</SectionHeader>
        <Text style={styles.url} numberOfLines={1}>
          {host}/<Text style={styles.slug}>{profile.slug}</Text>
        </Text>
        <TextField
          label={s.field}
          value={slug}
          onChangeText={(t) => {
            setSlug(t.toLowerCase());
            setError(null);
          }}
          autoCapitalize="none"
          autoCorrect={false}
          disabled={daysLeft > 0}
        />
        {statusText && daysLeft === 0 ? (
          <Body muted={status !== 'taken' && status !== 'ok'}>{statusText}</Body>
        ) : null}
      </Card>
      <ConfirmDialog
        visible={confirm}
        title={s.confirmTitle}
        body={s.confirmBody(host, slug)}
        confirmLabel={s.confirmYes}
        cancelLabel={s.confirmKeep}
        loading={busy}
        onConfirm={() => void save()}
        onCancel={() => setConfirm(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  url: { ...text.body, color: color.neutral[600], marginBottom: spacing[2] },
  slug: { ...fonts.bold, color: color.neutral[900] },
});
