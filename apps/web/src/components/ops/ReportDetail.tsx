'use client';
import { useState } from 'react';
import { errorText, opsFetch } from '../../ops/client-fetch';
import { formatDateTime, shortId } from '../../ops/format';
import type { ReportAction } from '../../ops/trust-schemas';
import type { AdminReport } from '../../ops/trust-types';
import { opsStrings as s } from '../../strings/ops';
import { trustStrings } from '../../strings/ops-trust';
import { ConfirmDialog } from './ConfirmDialog';

const t = trustStrings.rep;
const label = 'block text-sm font-bold text-neutral-800';
const field = 'mt-1 block w-full rounded-inner bg-secondary px-3 py-2 text-base text-neutral-900';

/** Biện pháp theo loại đối tượng (lựa chọn chặt nhất: RPC vẫn kiểm lại). `terminate` chỉ quản trị. */
const ACTIONS_BY_TARGET: Record<AdminReport['targetType'], ReportAction[]> = {
  profile: ['warn', 'discovery_hidden', 'suspend_owner', 'terminate'],
  media: ['warn', 'hide_media'],
  review: ['warn', 'hide_review'],
  customer: ['warn', 'restrict_customer', 'suspend_customer', 'terminate'],
  booking: ['warn'],
};

const primitives = (o: Record<string, unknown> | undefined) =>
  Object.entries(o ?? {}).filter(([, v]) => ['string', 'number', 'boolean'].includes(typeof v));

type Props = { report: AdminReport; role: 'moderator' | 'admin'; onDone: () => void };

export function ReportDetail({ report, role, onDone }: Props) {
  const allowed = (['none', ...ACTIONS_BY_TARGET[report.targetType]] as ReportAction[]).filter(
    (a) => a !== 'terminate' || role === 'admin',
  );
  const [action, setAction] = useState<ReportAction>('none');
  const [reason, setReason] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const open = report.status === 'open' || report.status === 'in_review';
  const snapshot = primitives(report.snapshot);

  async function resolve() {
    setBusy(true);
    const r = await opsFetch(`/api/ops/reports/${report.reportId}/resolve`, {
      method: 'POST',
      body: { action, reason: reason.trim() },
    });
    setBusy(false);
    setConfirm(false);
    if (!r.ok) return setMessage(errorText(r.code, r.detail));
    setMessage(t.done);
    onDone();
  }

  return (
    <div className="space-y-5">
      <dl className="space-y-1 text-sm">
        <dt className="text-section-label">
          {t.types[report.targetType]} · {report.severity ? t.severities[report.severity] : '—'}
        </dt>
        <dd className="font-bold">{report.reason}</dd>
        {report.detail && (
          <dd>
            {t.detail}: {report.detail}
          </dd>
        )}
        {report.targetId && (
          <dd>
            {t.targetId}: {shortId(report.targetId)}
          </dd>
        )}
        {report.targetOwnerId && (
          <dd>
            {t.owner}: {shortId(report.targetOwnerId)}
          </dd>
        )}
        {report.reporterRole && (
          <dd>
            {t.reporterRole}: {report.reporterRole}
          </dd>
        )}
        {report.claimBasis && (
          <dd>
            {t.claimBasis}: {report.claimBasis}
          </dd>
        )}
        <dd>{formatDateTime(report.createdAt)}</dd>
        {report.openCountSameTarget > 1 && <dd>{t.sameTarget(report.openCountSameTarget)}</dd>}
        {report.resolution && (
          <dd>
            {t.resolution}: {report.resolution}
            {report.handledAt ? ` · ${formatDateTime(report.handledAt)}` : ''}
          </dd>
        )}
      </dl>
      <p className="text-xs text-neutral-600">{t.reporterHidden}</p>
      {snapshot.length > 0 && (
        <section>
          <h3 className="text-section-label">{t.snapshot}</h3>
          <ul className="mt-1 space-y-1 text-sm">
            {snapshot.map(([k, v]) => (
              <li key={k}>
                {k}: {String(v)}
              </li>
            ))}
          </ul>
        </section>
      )}
      {message && (
        <p role="status" className="font-bold text-accent">
          {message}
        </p>
      )}
      {open && (
        <section className="space-y-3 border-t border-divider pt-4">
          <h3 className="text-section-label">{t.resolveSection}</h3>
          <label className={label}>
            {t.action}
            <select
              value={action}
              onChange={(e) => setAction(e.target.value as ReportAction)}
              className={field}
            >
              {allowed.map((a) => (
                <option key={a} value={a}>
                  {t.actions[a]}
                </option>
              ))}
            </select>
          </label>
          <p className="text-sm text-neutral-600">{t.consequence[action]}</p>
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
            disabled={busy || reason.trim().length < 5}
            onClick={() => setConfirm(true)}
            className="min-h-touch rounded-pill bg-ink px-6 font-bold text-white disabled:opacity-50"
          >
            {t.resolve}
          </button>
          {role !== 'admin' && <p className="text-xs text-neutral-600">{t.adminOnly}</p>}
        </section>
      )}
      <ConfirmDialog
        open={confirm}
        danger={action !== 'none'}
        busy={busy}
        title={t.resolveTitle}
        confirmLabel={t.confirm}
        cancelLabel={s.common.cancel}
        onCancel={() => setConfirm(false)}
        onConfirm={() => void resolve()}
      >
        <p className="font-bold">{t.actions[action]}</p>
        <p className="mt-1">{t.consequence[action]}</p>
        <p className="mt-2 text-sm">{t.resolveBody}</p>
      </ConfirmDialog>
    </div>
  );
}
