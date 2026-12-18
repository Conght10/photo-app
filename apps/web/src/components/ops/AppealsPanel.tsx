'use client';
import { useCallback, useEffect, useState } from 'react';
import { errorText, opsFetch } from '../../ops/client-fetch';
import { formatDateTime } from '../../ops/format';
import type { AppealItem, AppealsPage } from '../../ops/media-types';
import { opsStrings as s } from '../../strings/ops';
import { ConfirmDialog } from './ConfirmDialog';

type Pending = { appeal: AppealItem; decision: 'upheld' | 'rejected' };

export function AppealsPanel() {
  const [items, setItems] = useState<AppealItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [forms, setForms] = useState<Record<number, { reason: string; code: string }>>({});
  const [pending, setPending] = useState<Pending | null>(null);
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    const r = await opsFetch<AppealsPage>('/api/ops/appeals?status=open');
    if (r.ok) setItems(r.data.items);
    else setError(errorText(r.code, r.detail));
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  async function showPreview(mediaId: string) {
    const r = await opsFetch<{ url: string }>(`/api/ops/media/${mediaId}/preview`);
    if (r.ok) setPreviews((p) => ({ ...p, [mediaId]: r.data.url }));
    else setError(errorText(r.code, r.detail));
  }

  async function submit() {
    if (!pending) return;
    const f = forms[pending.appeal.appealId] ?? {
      reason: '',
      code: pending.appeal.rejectCode ?? 'P05',
    };
    setBusy(true);
    const r = await opsFetch(`/api/ops/appeals/${pending.appeal.appealId}/decision`, {
      method: 'POST',
      body: { decision: pending.decision, reasonCode: f.code, reason: f.reason.trim() },
    });
    setBusy(false);
    setPending(null);
    if (r.ok) {
      setMessage(s.appeals.done);
      void load();
    } else setError(errorText(r.code, r.detail));
  }

  return (
    <section aria-label={s.appeals.title} className="card-soft p-4">
      <h2 className="font-display text-xl">{s.appeals.title}</h2>
      {error && (
        <p role="alert" className="font-bold text-danger-fg">
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="font-bold text-accent">
          {message}
        </p>
      )}
      {items && items.length === 0 && <p className="py-4 text-neutral-600">{s.appeals.empty}</p>}
      <ul className="mt-3 space-y-4">
        {(items ?? []).map((a) => {
          const f = forms[a.appealId] ?? {
            reason: '',
            code: a.rejectCode && /^P0[1-9]$/.test(a.rejectCode) ? a.rejectCode : 'P05',
          };
          const set = (patch: Partial<typeof f>) =>
            setForms((cur) => ({ ...cur, [a.appealId]: { ...f, ...patch } }));
          const ok = f.reason.trim().length >= 5;
          return (
            <li key={a.appealId} className="space-y-2 border-t border-divider pt-3 text-sm">
              <p className="text-neutral-600">
                {formatDateTime(a.createdAt)} ·{' '}
                {a.subjectType === 'media'
                  ? a.rejectCode
                    ? `${s.appeals.original}: ${a.rejectCode}`
                    : ''
                  : s.appeals.typeAction}
              </p>
              <p className="font-bold">{s.appeals.body}</p>
              <p className="whitespace-pre-wrap">{a.body}</p>
              {a.mediaId && !previews[a.mediaId] && (
                <button
                  type="button"
                  className="min-h-touch font-bold text-accent underline"
                  onClick={() => void showPreview(a.mediaId as string)}
                >
                  {s.media.previewReload}
                </button>
              )}
              {a.mediaId && previews[a.mediaId] && (
                <img
                  src={previews[a.mediaId]}
                  alt={s.media.previewAlt}
                  referrerPolicy="no-referrer"
                  className="max-h-72 rounded-inner"
                />
              )}
              <div className="flex flex-wrap items-end gap-3">
                <label className="text-sm font-bold">
                  {s.appeals.reasonCode}
                  <input
                    value={f.code}
                    maxLength={40}
                    onChange={(e) => set({ code: e.target.value })}
                    className="mt-1 block rounded-inner bg-secondary px-3 py-2"
                  />
                </label>
                <label className="min-w-64 flex-1 text-sm font-bold">
                  {s.common.reason}
                  <input
                    value={f.reason}
                    maxLength={500}
                    onChange={(e) => set({ reason: e.target.value })}
                    className="mt-1 block w-full rounded-inner bg-secondary px-3 py-2"
                  />
                </label>
              </div>
              <div className="flex gap-3">
                <button
                  type="button"
                  disabled={!ok || busy}
                  onClick={() => setPending({ appeal: a, decision: 'upheld' })}
                  className="min-h-touch rounded-pill bg-ink px-5 font-bold text-white disabled:opacity-50"
                >
                  {s.appeals.uphold}
                </button>
                <button
                  type="button"
                  disabled={!ok || busy}
                  onClick={() => setPending({ appeal: a, decision: 'rejected' })}
                  className="min-h-touch px-4 font-bold text-danger-fg disabled:opacity-50"
                >
                  {s.appeals.dismiss}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      <ConfirmDialog
        open={pending !== null}
        busy={busy}
        title={s.appeals.confirmTitle}
        confirmLabel={s.appeals.confirm}
        cancelLabel={s.common.cancel}
        onCancel={() => setPending(null)}
        onConfirm={() => void submit()}
      >
        <p>{s.appeals.confirmBody}</p>
      </ConfirmDialog>
    </section>
  );
}
