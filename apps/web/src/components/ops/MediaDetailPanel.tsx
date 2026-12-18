import { MODERATION_REJECT_CODES } from '@shotbook/shared';
import { opsStrings as s } from '../../strings/ops';
import { formatDateTime, shortId } from '../../ops/format';
import type { MediaReview } from '../../ops/media-types';
import { FlagChip, StatusChip } from './StatusChip';

export type DecisionForm = { reason: string; rejectCode: string; note: string };
export type PreviewState =
  { state: 'loading' } | { state: 'ready'; url: string } | { state: 'error'; message: string };

type Props = {
  review: MediaReview;
  operatorId: string;
  preview: PreviewState;
  form: DecisionForm;
  busy: boolean;
  categoryName: string | undefined;
  onForm: (next: DecisionForm) => void;
  onReloadPreview: () => void;
  onClaim: () => void;
  onApprove: () => void;
  onReject: () => void;
};

export function MediaDetailPanel({
  review,
  operatorId,
  preview,
  form,
  busy,
  categoryName,
  onForm,
  onReloadPreview,
  onClaim,
  onApprove,
  onReject,
}: Props) {
  const { media, owner, item, history } = review;
  const pending = media.status === 'pending_review';
  const claimedByMe = item?.status === 'claimed' && item.claimedBy === operatorId;
  const claimedByOther = item?.status === 'claimed' && item.claimedBy !== operatorId;
  const noteMissing = form.rejectCode === 'P09' && form.note.trim().length === 0;
  const reasonOk = form.reason.trim().length >= 5;
  const label = 'block text-sm font-bold text-neutral-800';
  const field = 'mt-1 block w-full rounded-inner bg-secondary px-3 py-2 text-base text-neutral-900';

  return (
    <div className="space-y-5">
      <div className="flex min-h-[320px] items-center justify-center rounded-card bg-photoPlaceholder p-2">
        {preview.state === 'loading' && <p>{s.media.previewLoading}</p>}
        {preview.state === 'error' && (
          <p role="alert" className="text-center font-bold text-danger-fg">
            {preview.message}
          </p>
        )}
        {preview.state === 'ready' && (
          <img
            src={preview.url}
            alt={s.media.previewAlt}
            referrerPolicy="no-referrer"
            onError={onReloadPreview}
            className="max-h-[70vh] max-w-full rounded-inner object-contain"
          />
        )}
      </div>
      <button
        type="button"
        onClick={onReloadPreview}
        className="min-h-touch text-sm font-bold text-accent underline"
      >
        {s.media.previewReload}
      </button>

      <section className="grid gap-4 sm:grid-cols-2">
        <dl className="space-y-1 text-sm">
          <dt className="text-section-label">{s.media.photographer}</dt>
          <dd className="font-bold">{owner.displayName ?? shortId(owner.id)}</dd>
          <dd>
            {s.media.owner.slug}: {owner.slug ?? '—'}
          </dd>
          <dd>
            {s.media.owner.status}: {owner.status ?? '—'}
          </dd>
          {owner.memberSince && (
            <dd>
              {s.media.owner.since}: {formatDateTime(owner.memberSince)}
            </dd>
          )}
          <dd>
            {s.media.owner.verified}: {owner.verified ? s.media.owner.yes : s.media.owner.no}
          </dd>
          <dd>
            {s.media.owner.approved}: {owner.approvedSampleCount ?? 0}
          </dd>
          <dd>
            {s.media.owner.rejected}: {owner.rejectedCount ?? 0}
          </dd>
        </dl>
        <dl className="space-y-1 text-sm">
          <dt className="text-section-label">{s.media.kind[media.kind]}</dt>
          <dd>
            {s.media.photo.size}: {media.width ?? '?'}×{media.height ?? '?'}
          </dd>
          {categoryName && (
            <dd>
              {s.media.columns.category}: {categoryName}
            </dd>
          )}
          {media.hasPeople && (
            <dd>
              {s.media.photo.consent}:{' '}
              {media.subjectsConsent ? s.media.owner.yes : s.media.owner.no}
            </dd>
          )}
          {media.caption && (
            <dd>
              {s.media.photo.caption}: {media.caption}
            </dd>
          )}
          <dd className="flex flex-wrap gap-1 pt-1">
            <StatusChip
              status={
                item?.status ?? (media.status === 'pending_review' ? 'pending' : media.status)
              }
            />
            {(item?.flags ?? []).map((f) => (
              <FlagChip key={f} flag={f} />
            ))}
          </dd>
        </dl>
      </section>

      <section>
        <h3 className="text-section-label">{s.media.history}</h3>
        {history.length === 0 ? (
          <p className="text-sm text-neutral-600">{s.media.historyEmpty}</p>
        ) : (
          <ul className="mt-1 space-y-1 text-sm">
            {history.map((h, i) => (
              <li key={i}>
                {formatDateTime(h.createdAt)} · {s.media.decisions[h.decision] ?? h.decision}
                {h.reasonCode ? ` (${h.reasonCode})` : ''} · {shortId(h.decidedBy)}
              </li>
            ))}
          </ul>
        )}
      </section>

      {pending && (
        <section className="space-y-3 border-t border-divider pt-4">
          {claimedByOther && (
            <p className="font-bold text-status-warning-fg">{s.media.claimedByOther}</p>
          )}
          {claimedByMe ? (
            <p className="text-sm text-neutral-600">{s.media.claimedByMe}</p>
          ) : (
            !claimedByOther &&
            item && (
              <button
                type="button"
                disabled={busy}
                onClick={onClaim}
                className="min-h-touch rounded-pill bg-secondary px-5 font-bold"
              >
                {s.media.claim}
              </button>
            )
          )}
          <label className={label}>
            {s.common.reason}
            <textarea
              value={form.reason}
              onChange={(e) => onForm({ ...form, reason: e.target.value })}
              rows={2}
              maxLength={500}
              className={field}
            />
          </label>
          <div className="flex flex-wrap gap-2">
            {s.media.reasonPresets.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => onForm({ ...form, reason: p })}
                className="rounded-pill bg-secondary px-3 py-1 text-xs font-bold"
              >
                {p}
              </button>
            ))}
          </div>
          <label className={label}>
            {s.media.rejectCode}
            <select
              value={form.rejectCode}
              onChange={(e) => onForm({ ...form, rejectCode: e.target.value })}
              className={field}
            >
              {MODERATION_REJECT_CODES.map((c) => (
                <option key={c} value={c}>
                  {s.media.rejectCodes[c]}
                </option>
              ))}
            </select>
          </label>
          <label className={label}>
            {s.common.note}
            <input
              value={form.note}
              maxLength={200}
              onChange={(e) => onForm({ ...form, note: e.target.value })}
              className={field}
            />
          </label>
          {noteMissing && (
            <p className="text-sm font-bold text-danger-fg">{s.media.rejectNoteRequired}</p>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={busy || !reasonOk || claimedByOther}
              onClick={onApprove}
              className="min-h-touch rounded-pill bg-ink px-6 font-bold text-white disabled:opacity-50"
            >
              {s.media.approve} (A)
            </button>
            <button
              type="button"
              disabled={busy || !reasonOk || noteMissing || claimedByOther}
              onClick={onReject}
              className="min-h-touch px-4 font-bold text-danger-fg disabled:opacity-50"
            >
              {s.media.reject} (R)
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
