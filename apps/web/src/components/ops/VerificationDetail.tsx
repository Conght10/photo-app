'use client';
import { useEffect, useState } from 'react';
import { errorText, opsFetch } from '../../ops/client-fetch';
import { formatDateTime, shortId } from '../../ops/format';
import { VERIFICATION_REJECT_CODES } from '../../ops/trust-schemas';
import type { AdminVerificationItem, VerificationFiles } from '../../ops/trust-types';
import { opsStrings as s } from '../../strings/ops';
import { trustStrings } from '../../strings/ops-trust';
import { ConfirmDialog } from './ConfirmDialog';

const t = trustStrings.ver;
type Dialog = 'approve' | 'reject' | 'revoke' | null;
const label = 'block text-sm font-bold text-neutral-800';
const field = 'mt-1 block w-full rounded-inner bg-secondary px-3 py-2 text-base text-neutral-900';

type Props = {
  item: AdminVerificationItem;
  role: 'moderator' | 'admin';
  onDone: () => void;
};

/** Giấy tờ chỉ qua URL ký (≤ 5 phút), nạp khi bấm nút (mỗi lần xem ghi audit); xoá khỏi state khi hết hạn hoặc đổi hồ sơ. */
export function VerificationDetail({ item, role, onDone }: Props) {
  const [files, setFiles] = useState<VerificationFiles | null>(null);
  const [fileState, setFileState] = useState<'idle' | 'loading' | 'expired' | string>('idle');
  const [reason, setReason] = useState('');
  const [verifiedName, setVerifiedName] = useState('');
  const [payerName, setPayerName] = useState('');
  const [matches, setMatches] = useState(false);
  const [rejectCode, setRejectCode] = useState<string>(VERIFICATION_REJECT_CODES[0]);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!files) return;
    const timer = setTimeout(() => {
      setFiles(null);
      setFileState('expired');
    }, files.expiresIn * 1000);
    return () => clearTimeout(timer);
  }, [files]);

  async function loadFiles() {
    setFileState('loading');
    setFiles(null);
    const r = await opsFetch<VerificationFiles>(`/api/ops/verifications/${item.verificationId}/file`);
    if (r.ok) {
      setFiles(r.data);
      setFileState('idle');
    } else setFileState(errorText(r.code, r.detail));
  }

  const reasonOk = reason.trim().length >= 5;
  const actionable = item.status === 'pending' || item.status === 'needs_recheck';
  const approveOk =
    reasonOk && matches && verifiedName.trim().length > 0 && payerName.trim().length > 0;

  async function run(kind: Exclude<Dialog, null>) {
    setBusy(true);
    const r =
      kind === 'revoke'
        ? await opsFetch('/api/ops/verifications/revoke', {
            method: 'POST',
            body: { ownerId: item.ownerId, reason: reason.trim() },
          })
        : await opsFetch(`/api/ops/verifications/${item.verificationId}/decision`, {
            method: 'POST',
            body:
              kind === 'approve'
                ? {
                    decision: 'approve',
                    nameMatchesBank: true,
                    verifiedName: verifiedName.trim(),
                    bankCheck: { payerName: payerName.trim() },
                    reason: reason.trim(),
                  }
                : { decision: 'reject', rejectCode, reason: reason.trim() },
          });
    setBusy(false);
    setDialog(null);
    if (!r.ok) return setMessage(errorText(r.code, r.detail));
    setFiles(null);
    setMessage(t.done);
    onDone();
  }

  const dialogText = {
    approve: [t.approveTitle, t.approveBody],
    reject: [t.rejectTitle, t.rejectBody],
    revoke: [t.revokeTitle, t.revokeBody],
  } as const;
  const [dTitle, dBody] = dialog ? dialogText[dialog] : ['', ''];

  return (
    <div className="space-y-5">
      <dl className="space-y-1 text-sm">
        <dt className="text-section-label">{t.columns.name}</dt>
        <dd className="font-bold">{item.displayName || shortId(item.ownerId)}</dd>
        {item.declaredName && (
          <dd>
            {t.declaredName}: {item.declaredName}
          </dd>
        )}
        <dd>
          {t.columns.status}: {t.statuses[item.status] ?? item.status}
        </dd>
        {item.submittedAt && (
          <dd>
            {t.columns.submitted}: {formatDateTime(item.submittedAt)}
          </dd>
        )}
        {item.transferClaimed && <dd>{t.transferClaimed}</dd>}
        {item.recheckDeadline && (
          <dd>
            {t.recheck}: {formatDateTime(item.recheckDeadline)}
          </dd>
        )}
      </dl>

      <section className="space-y-2">
        <p className="text-xs text-neutral-600">{t.filesNote}</p>
        <button
          type="button"
          disabled={fileState === 'loading'}
          onClick={() => void loadFiles()}
          className="min-h-touch rounded-pill bg-secondary px-5 font-bold"
        >
          {fileState === 'expired' ? t.filesExpired : t.loadFiles}
        </button>
        {fileState === 'loading' && <p>{t.filesLoading}</p>}
        {fileState !== 'idle' && fileState !== 'loading' && fileState !== 'expired' && (
          <p role="alert" className="font-bold text-danger-fg">
            {fileState}
          </p>
        )}
        {files && (
          <div className="space-y-2">
            {files.verificationCode && (
              <p className="text-sm">
                {t.code}: <strong>{files.verificationCode}</strong>
              </p>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <img
                src={files.front}
                alt={t.frontAlt}
                referrerPolicy="no-referrer"
                className="max-h-[50vh] w-full rounded-inner object-contain"
              />
              <img
                src={files.selfie}
                alt={t.selfieAlt}
                referrerPolicy="no-referrer"
                className="max-h-[50vh] w-full rounded-inner object-contain"
              />
            </div>
          </div>
        )}
      </section>

      {message && (
        <p role="status" className="font-bold text-accent">
          {message}
        </p>
      )}

      {(actionable || item.status === 'approved') && (
        <section className="space-y-3 border-t border-divider pt-4">
          <label className={label}>
            {s.common.reason}
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={2}
              maxLength={500}
              className={field}
            />
          </label>
          {actionable && (
            <>
              <label className={label}>
                {t.verifiedName}
                <input
                  value={verifiedName}
                  maxLength={80}
                  onChange={(e) => setVerifiedName(e.target.value)}
                  className={field}
                />
              </label>
              <label className={label}>
                {t.payerName}
                <input
                  value={payerName}
                  maxLength={80}
                  onChange={(e) => setPayerName(e.target.value)}
                  className={field}
                />
              </label>
              <label className="flex min-h-touch items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={matches}
                  onChange={(e) => setMatches(e.target.checked)}
                  className="h-5 w-5"
                />
                {t.matches}
              </label>
              <label className={label}>
                {t.rejectCode}
                <select
                  value={rejectCode}
                  onChange={(e) => setRejectCode(e.target.value)}
                  className={field}
                >
                  {VERIFICATION_REJECT_CODES.map((c) => (
                    <option key={c} value={c}>
                      {t.rejectCodes[c]}
                    </option>
                  ))}
                </select>
              </label>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={busy || !approveOk}
                  onClick={() => setDialog('approve')}
                  className="min-h-touch rounded-pill bg-ink px-6 font-bold text-white disabled:opacity-50"
                >
                  {t.approve}
                </button>
                <button
                  type="button"
                  disabled={busy || !reasonOk}
                  onClick={() => setDialog('reject')}
                  className="min-h-touch px-4 font-bold text-danger-fg disabled:opacity-50"
                >
                  {t.reject}
                </button>
              </div>
            </>
          )}
          {item.status === 'approved' &&
            (role === 'admin' ? (
              <button
                type="button"
                disabled={busy || !reasonOk}
                onClick={() => setDialog('revoke')}
                className="min-h-touch px-4 font-bold text-danger-fg disabled:opacity-50"
              >
                {t.revoke}
              </button>
            ) : (
              <p className="text-sm text-neutral-600">{t.adminOnly}</p>
            ))}
        </section>
      )}

      <ConfirmDialog
        open={dialog !== null}
        danger={dialog !== 'approve'}
        busy={busy}
        title={dTitle}
        confirmLabel={t.confirm}
        cancelLabel={s.common.cancel}
        onCancel={() => setDialog(null)}
        onConfirm={() => dialog && void run(dialog)}
      >
        <p>{dBody}</p>
        <p className="mt-2 text-sm">{reason.trim()}</p>
      </ConfirmDialog>
    </div>
  );
}
