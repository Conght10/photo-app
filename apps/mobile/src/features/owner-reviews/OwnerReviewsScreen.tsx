import { useEffect, useState } from 'react';
import { Alert, StyleSheet, Text, TextInput, View } from 'react-native';
import { ownerReviewsRepo } from '@/data/owner-reviews-repository';
import type { OwnerReview, ReviewReportReason, ReviewSnapshot } from '@/data/owner-reviews-types';
import { Banner } from '@/ui/Banner';
import { Button } from '@/ui/Button';
import { Choice } from '@/ui/Choice';
import { ConfirmDialog } from '@/ui/ConfirmDialog';
import { FilterChips } from '@/ui/FilterChips';
import { RatingSummary } from '@/ui/RatingSummary';
import { ReviewCard } from '@/ui/ReviewCard';
import { Screen } from '@/ui/Screen';
import { Sheet } from '@/ui/Sheet';
import { useToast } from '@/ui/Toast';
import { color, spacing, text } from '@/ui/tokens';
import { ownerReviewStrings as s } from '@/features/settings/owner-reviews-strings';

const replyErrorText = ({ error, detail }: { error: string; detail?: string | undefined }): string =>
  error === 'ALREADY_EXISTS' ? s.replyExists
    : error === 'VALIDATION' && detail === 'CONTENT_REJECTED' ? s.replyRejected
    : error === 'RATE_LIMITED' ? s.rateLimited
    : error === 'NOT_FOUND' ? s.notFound
    : s.failed;

const empty: ReviewSnapshot = { items: [], count: 0, average: null };

export function OwnerReviewsScreen() {
  const toast = useToast();
  const [snapshot, setSnapshot] = useState(empty);
  const [filter, setFilter] = useState<'all' | 'unanswered'>('all');
  const [replyItem, setReplyItem] = useState<OwnerReview | null>(null);
  const [reportItem, setReportItem] = useState<OwnerReview | null>(null);
  const [reply, setReply] = useState('');
  const [reason, setReason] = useState<ReviewReportReason | null>(null);
  const [confirm, setConfirm] = useState(false);
  const load = async () => { const result = await ownerReviewsRepo().list(); if (result.ok) setSnapshot(result.value); };
  useEffect(() => { void load(); }, []);

  const sendReply = async () => {
    if (!replyItem) return;
    const result = await ownerReviewsRepo().reply(replyItem.id, reply);
    if (!result.ok) { setConfirm(false); Alert.alert(s.alertTitle, replyErrorText(result)); return; }
    setConfirm(false); setReplyItem(null); setReply(''); toast.show(s.replySent); await load();
  };
  const sendReport = async () => {
    if (!reportItem || !reason) return;
    const result = await ownerReviewsRepo().report(reportItem.id, reason);
    if (!result.ok) { Alert.alert(s.alertTitle, result.error === 'ALREADY_EXISTS' ? s.reportExists : replyErrorText(result)); return; }
    setReportItem(null); setReason(null); toast.show(s.reportSent); await load();
  };

  const unanswered = snapshot.items.filter((item) => item.status === 'published' && !item.reply).length;
  const items = filter === 'all' ? snapshot.items : snapshot.items.filter((item) => item.status === 'published' && !item.reply);
  return <Screen back eyebrow={s.eyebrow} title={s.title} onRefresh={() => { void load(); return undefined; }}>
    <RatingSummary count={snapshot.count} score={snapshot.count >= 3 ? snapshot.average : null} />
    <FilterChips accessibilityLabel={s.title} options={[{ value: 'all', label: s.all(snapshot.items.length) }, { value: 'unanswered', label: s.unanswered(unanswered) }]} value={[filter]} onChange={([next]) => setFilter(next ?? 'all')} />
    {items.length === 0 ? <Banner tone="neutral" text={filter === 'all' ? s.empty : s.emptyUnanswered} /> : items.map((item) => <View style={styles.card} key={item.id}>
      {item.status !== 'published' ? <Text style={text.caption}>{item.status === 'held' ? s.held : s.hidden}</Text> : null}
      <ReviewCard authorName={item.authorName} shootMonth={item.shootMonth} rating={item.rating} body={item.body} reply={item.reply ?? undefined} />
      <View style={styles.actions}>
        {!item.reply && item.status === 'published' ? <Button label={s.reply} variant="ghost" compact onPress={() => { setReplyItem(item); setReply(''); }} /> : null}
        <Button label={s.report} variant="ghost" compact onPress={() => { setReportItem(item); setReason(null); }} />
      </View>
    </View>)}
    <Text style={text.caption}>{s.footnote}</Text>
    <Sheet visible={replyItem !== null} title={s.reply} onClose={() => setReplyItem(null)}>
      <View style={styles.sheetContent}>
        <TextInput value={reply} onChangeText={setReply} maxLength={500} multiline placeholder={s.replyPlaceholder} style={styles.input} />
        <Text style={text.caption}>{reply.length}/500</Text>
        <Button label={s.submitReply} disabled={!reply.trim()} onPress={() => setConfirm(true)} />
      </View>
    </Sheet>
    <Sheet visible={reportItem !== null} title={s.reportTitle} onClose={() => setReportItem(null)}>
      <View style={styles.sheetContent}>
        <Choice label={s.reportTitle} options={s.reasons} value={reason} onChange={setReason} />
        <Button label={s.sendReport} disabled={!reason} onPress={() => void sendReport()} />
      </View>
    </Sheet>
    <ConfirmDialog visible={confirm} title={s.confirmTitle} body={s.confirmBody} confirmLabel={s.confirm} cancelLabel={s.cancel} onConfirm={() => void sendReply()} onCancel={() => setConfirm(false)} />
  </Screen>;
}

const styles = StyleSheet.create({
  card: { gap: spacing[2] }, actions: { flexDirection: 'row', gap: spacing[2] },
  sheetContent: { gap: spacing[3], paddingVertical: spacing[3] },
  input: { minHeight: 112, padding: spacing[3], backgroundColor: color.white, borderRadius: 12, textAlignVertical: 'top', ...text.body },
});
