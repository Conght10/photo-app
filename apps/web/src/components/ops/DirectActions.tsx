'use client';
import { useState } from 'react';
import { errorText, opsFetch } from '../../ops/client-fetch';
import { REVIEW_HIDE_CODES } from '../../ops/trust-schemas';
import { opsStrings as s } from '../../strings/ops';
import { trustStrings } from '../../strings/ops-trust';
import { ConfirmDialog } from './ConfirmDialog';

const t = trustStrings.rep;
const label = 'block text-sm font-bold text-neutral-800';
const field = 'mt-1 block w-full rounded-inner bg-secondary px-3 py-2 text-base text-neutral-900';

const KINDS = [
  { id: 'hide_review', admin: false },
  { id: 'restore_review', admin: false },
  { id: 'counts_on', admin: false },
  { id: 'counts_off', admin: false },
  { id: 'suspend', admin: false },
  { id: 'unsuspend', admin: true },
  { id: 'evidence', admin: true },
] as const;
type Kind = (typeof KINDS)[number]['id'];

const KIND_LABEL: Record<Kind, string> = {
  hide_review: t.hideReview,
  restore_review: t.restoreReview,
  counts_on: t.countsOn,
  counts_off: t.countsOff,
  suspend: t.suspend,
  unsuspend: t.unsuspend,
  evidence: t.evidence,
};

/** Thao tác trực tiếp không qua báo cáo; mục chỉ-quản-trị bị ẩn với kiểm duyệt viên (server vẫn chặn). */
export function DirectActions({ role }: { role: 'moderator' | 'admin' }) {
  const kinds = KINDS.filter((k) => role === 'admin' || !k.admin);
  const [kind, setKind] = useState<Kind>('hide_review');
  const [id, setId] = useState('');
  const [target, setTarget] = useState<'profile' | 'customer'>('profile');
  const [reviewCode, setReviewCode] = useState<string>(REVIEW_HIDE_CODES[0]);
  const [restoreCode, setRestoreCode] = useState<string>(t.restoreCodeDefault);
  const [requester, setRequester] = useState<'customer' | 'authority'>('customer');
  const [reason, setReason] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [evidence, setEvidence] = useState<string | null>(null);

  const isReview = kind.endsWith('review') || kind.startsWith('counts');
  const isSuspension = kind === 'suspend' || kind === 'unsuspend';
  const ready = /^[0-9a-fA-F-]{36}$/.test(id.trim()) && reason.trim().length >= 5;

  function request(): { path: string; body: unknown } {
    const reasonText = reason.trim();
    const target_id = id.trim();
    if (isSuspension)
      return {
        path: '/api/ops/suspensions',
        body: { target, op: kind, targetId: target_id, reason: reasonText },
      };
    if (kind === 'evidence')
      return {
        path: `/api/ops/bookings/${target_id}/evidence`,
        body: { requesterKind: requester, reason: reasonText },
      };
    const op =
      kind === 'hide_review'
        ? { op: 'hide', reasonCode: reviewCode }
        : kind === 'restore_review'
          ? { op: 'restore', reasonCode: restoreCode }
          : { op: 'set_counts', counts: kind === 'counts_on' };
    return { path: `/api/ops/reviews/${target_id}/action`, body: { ...op, reason: reasonText } };
  }

  async function run() {
    setBusy(true);
    setEvidence(null);
    const { path, body } = request();
    const r = await opsFetch<{ evidence?: unknown }>(path, { method: 'POST', body });
    setBusy(false);
    setConfirm(false);
    if (!r.ok) return setMessage(errorText(r.code, r.detail));
    setMessage(kind === 'evidence' ? t.evidenceDone : t.ran);
    if (kind === 'evidence') setEvidence(JSON.stringify(r.data.evidence, null, 2));
  }

  return (
    <section aria-label={t.direct} className="card-soft space-y-3 p-4">
      <h2 className="font-display text-xl">{t.direct}</h2>
      <p className="text-sm text-neutral-600">{t.directNote}</p>
      <label className={label}>
        {t.action}
        <select value={kind} onChange={(e) => setKind(e.target.value as Kind)} className={field}>
          {kinds.map((k) => (
            <option key={k.id} value={k.id}>
              {KIND_LABEL[k.id]}
            </option>
          ))}
        </select>
      </label>
      {isSuspension && (
        <label className={label}>
          {t.suspendTarget}
          <select
            value={target}
            onChange={(e) => setTarget(e.target.value as 'profile' | 'customer')}
            className={field}
          >
            {Object.entries(t.targets).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className={label}>
        {isReview ? t.reviewId : kind === 'evidence' ? t.bookingId : t.targetIdLabel}
        <input value={id} onChange={(e) => setId(e.target.value)} className={field} />
      </label>
      {kind === 'hide_review' && (
        <select
          aria-label={t.action}
          value={reviewCode}
          onChange={(e) => setReviewCode(e.target.value)}
          className={field}
        >
          {REVIEW_HIDE_CODES.map((c) => (
            <option key={c} value={c}>
              {t.reviewCodes[c]}
            </option>
          ))}
        </select>
      )}
      {kind === 'restore_review' && (
        <label className={label}>
          {t.restoreCode}
          <input
            value={restoreCode}
            maxLength={40}
            onChange={(e) => setRestoreCode(e.target.value)}
            className={field}
          />
        </label>
      )}
      {kind === 'evidence' && (
        <label className={label}>
          {t.requesterKind}
          <select
            value={requester}
            onChange={(e) => setRequester(e.target.value as 'customer' | 'authority')}
            className={field}
          >
            {Object.entries(t.requesters).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
      )}
      {kind === 'unsuspend' && <p className="text-sm font-bold text-danger-fg">{t.unsuspendWarn}</p>}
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
      <button
        type="button"
        disabled={busy || !ready}
        onClick={() => setConfirm(true)}
        className="min-h-touch rounded-pill bg-ink px-6 font-bold text-white disabled:opacity-50"
      >
        {t.run}
      </button>
      {message && (
        <p role="status" className="font-bold text-accent">
          {message}
        </p>
      )}
      {evidence && (
        <pre className="max-h-96 overflow-auto rounded-inner bg-secondary p-3 text-xs">
          {evidence}
        </pre>
      )}
      <ConfirmDialog
        open={confirm}
        danger
        busy={busy}
        title={t.runTitle}
        confirmLabel={t.confirm}
        cancelLabel={s.common.cancel}
        onCancel={() => setConfirm(false)}
        onConfirm={() => void run()}
      >
        <p className="font-bold">{KIND_LABEL[kind]}</p>
        <p className="mt-1">{t.runBody}</p>
      </ConfirmDialog>
    </section>
  );
}
