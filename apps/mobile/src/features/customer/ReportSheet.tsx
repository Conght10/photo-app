// UI: K11 — báo cáo (T7, Sheet). Mở từ K2 / K2b / K8; chưa đăng nhập → K4 reason=report.
import { REPORT_REASONS, type ReportReason } from '@shotbook/shared';
import { router } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { customerRepo } from '@/data/customer-repository';
import {
  MEDIA_REPORT_REASONS,
  REVIEW_REPORT_REASONS,
  type MediaReportReason,
  type ReportInput,
  type ReportTarget,
  type ReviewReportReason,
} from '@/data/customer-social-types';
import { runGated } from '@/lib/sign-in-gate';
import { Banner } from '@/ui/Banner';
import { Button } from '@/ui/Button';
import { Choice } from '@/ui/Choice';
import { Sheet } from '@/ui/Sheet';
import { TextField } from '@/ui/TextField';
import { useToast } from '@/ui/Toast';
import { spacing } from '@/ui/tokens';
import { reportErrorText } from './social-errors';
import { socialStrings } from './social-strings';
import { useCustomerAccess } from './use-customer-access';

const s = socialStrings.report;

export function ReportSheet({
  visible,
  target,
  targetName,
  onClose,
}: {
  visible: boolean;
  target: ReportTarget | null;
  targetName?: string;
  onClose: () => void;
}) {
  const toast = useToast();
  const [reason, setReason] = useState<ReportReason | ReviewReportReason | MediaReportReason | null>(
    null,
  );
  const [detail, setDetail] = useState('');
  const [reasonError, setReasonError] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => setReason(null), [target?.type]);
  const close = () => {
    setReason(null);
    setDetail('');
    setReasonError(false);
    setError(null);
    onClose();
  };
  const submit = async () => {
    if (!target || busy) return;
    if (!reason) return setReasonError(true);
    setReasonError(false);
    setError(null);
    setBusy(true);
    const input = {
      target,
      reason,
      detail: detail.trim(),
    } as ReportInput; // lý do chọn từ danh sách đúng loại đích (options bên dưới)
    const r = await customerRepo().report(input);
    setBusy(false);
    if (!r.ok) return setError(reportErrorText(r));
    toast.show(s.sent);
    close();
  };

  return (
    <Sheet visible={visible} title={s.title} onClose={close}>
      <View style={{ gap: spacing[3], paddingBottom: spacing[2] }}>
        <Banner
          tone="info"
          text={
            target?.type === 'review'
              ? s.introReview
              : target?.type === 'media'
                ? s.introMedia
                : s.introPhotographer(targetName ?? '')
          }
        />
        <Choice<ReportReason | ReviewReportReason | MediaReportReason>
          label={s.reasonLabel}
          value={reason}
          onChange={(v) => {
            setReason(v);
            setReasonError(false);
          }}
          options={
            target?.type === 'review'
              ? REVIEW_REPORT_REASONS.map((value) => ({ value, label: s.reviewReasons[value] }))
              : target?.type === 'media'
                ? MEDIA_REPORT_REASONS.map((value) => ({ value, label: s.mediaReasons[value] }))
                : REPORT_REASONS.map((value) => ({ value, label: s.reasons[value] }))
          }
        />
        {reasonError ? <Banner tone="danger" text={s.reasonRequired} /> : null}
        <TextField
          label={s.detailLabel}
          hint={s.detailHint}
          value={detail}
          onChangeText={setDetail}
          maxLength={s.detailMax}
          multiline
        />
        {error ? <Banner tone="danger" text={error} /> : null}
        <Button label={s.submit} onPress={() => void submit()} loading={busy} />
      </View>
    </Sheet>
  );
}

/**
 * Cổng + sheet báo cáo cho một màn: `ask(target)` mở K4 (reason=report, quay lại `returnTo`) nếu chưa đăng nhập,
 * ngược lại mở sheet. Nhúng `element` một lần trong màn.
 */
export function useReportSheet(returnTo: string, targetName?: string): {
  ask: (target: ReportTarget) => void;
  element: ReactNode;
} {
  const { out } = useCustomerAccess();
  const [target, setTarget] = useState<ReportTarget | null>(null);
  const ask = (t: ReportTarget) => runGated(out, 'report', returnTo, router.push, () => setTarget(t));
  const element = (
    <ReportSheet
      visible={target !== null}
      target={target}
      {...(targetName ? { targetName } : {})}
      onClose={() => setTarget(null)}
    />
  );
  return { ask, element };
}
