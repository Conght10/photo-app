'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { errorText, opsFetch } from '../../ops/client-fetch';
import type { MediaReview, QueueItem, QueuePage } from '../../ops/media-types';
import { opsStrings as s } from '../../strings/ops';
import { AppealsPanel } from './AppealsPanel';
import { ConfirmDialog } from './ConfirmDialog';
import { MediaDetailPanel, type DecisionForm, type PreviewState } from './MediaDetailPanel';
import { MediaQueueTable, isFlagged } from './MediaQueueTable';

const EMPTY_FORM: DecisionForm = { reason: '', rejectCode: 'P05', note: '' };
type Dialog = 'reject' | 'batch' | null;

export function MediaModeration({ operatorId }: { operatorId: string }) {
  const [items, setItems] = useState<QueueItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [onlyUnflagged, setOnlyUnflagged] = useState(false);
  const [categories, setCategories] = useState<Map<number, string>>(new Map());
  const [selected, setSelected] = useState<string | null>(null);
  const [review, setReview] = useState<MediaReview | null>(null);
  const [preview, setPreview] = useState<PreviewState>({ state: 'loading' });
  const [form, setForm] = useState<DecisionForm>(EMPTY_FORM);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [dialog, setDialog] = useState<Dialog>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const selectedRef = useRef<string | null>(null);
  selectedRef.current = selected;

  const loadQueue = useCallback(async () => {
    const r = await opsFetch<QueuePage>(`/api/ops/media/queue?onlyUnflagged=${onlyUnflagged}`);
    setNow(Date.now());
    setLoaded(true);
    if (r.ok) {
      setItems(r.data.items);
      setError(null);
    } else setError(errorText(r.code, r.detail));
  }, [onlyUnflagged]);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  useEffect(() => {
    void opsFetch<{ items: { id: number; name: string }[] }>(
      '/api/ops/catalog?kind=categories',
    ).then((r) => {
      if (r.ok) setCategories(new Map(r.data.items.map((c) => [c.id, c.name])));
    });
  }, []);

  const loadPreview = useCallback(async (id: string) => {
    setPreview({ state: 'loading' });
    const r = await opsFetch<{ url: string }>(`/api/ops/media/${id}/preview`);
    if (selectedRef.current !== id) return;
    setPreview(
      r.ok
        ? { state: 'ready', url: r.data.url }
        : { state: 'error', message: errorText(r.code, r.detail) },
    );
  }, []);

  const open = useCallback(
    async (id: string) => {
      setSelected(id);
      setReview(null);
      setForm(EMPTY_FORM);
      setMessage(null);
      void loadPreview(id);
      const r = await opsFetch<MediaReview>(`/api/ops/media/${id}`);
      if (selectedRef.current !== id) return;
      if (r.ok) setReview(r.data);
      else setMessage(errorText(r.code, r.detail));
    },
    [loadPreview],
  );

  async function claim() {
    if (!review?.item) return;
    setBusy(true);
    const r = await opsFetch(`/api/ops/moderation-items/${review.item.itemId}/claim`, {
      method: 'POST',
      body: {},
    });
    setBusy(false);
    if (!r.ok) setMessage(errorText(r.code, r.detail));
    else {
      setMessage(null);
      const fresh = await opsFetch<MediaReview>(`/api/ops/media/${review.media.id}`);
      if (fresh.ok) setReview(fresh.data);
      void loadQueue();
    }
  }

  async function decide(kind: 'approve' | 'reject') {
    if (!review) return;
    setBusy(true);
    const body =
      kind === 'approve'
        ? { decision: 'approve', reason: form.reason.trim() }
        : {
            decision: 'reject',
            reasonCode: form.rejectCode,
            reason: form.reason.trim(),
            ...(form.note.trim() ? { note: form.note.trim() } : {}),
          };
    const r = await opsFetch(`/api/ops/media/${review.media.id}/decision`, {
      method: 'POST',
      body,
    });
    setBusy(false);
    setDialog(null);
    if (!r.ok) return setMessage(errorText(r.code, r.detail));
    setMessage(kind === 'approve' ? s.media.done.approved : s.media.done.rejected);
    await advance(review.media.id);
  }

  /** Sau khi quyết định: bỏ khỏi danh sách và chuyển sang ảnh kế tiếp. */
  async function advance(doneId: string) {
    const idx = items.findIndex((i) => i.subjectId === doneId);
    const next = items.filter((i) => i.subjectId !== doneId)[
      Math.min(Math.max(idx, 0), items.length - 2)
    ];
    setItems((cur) => cur.filter((i) => i.subjectId !== doneId));
    setChecked((cur) => new Set([...cur].filter((x) => x !== doneId)));
    setReview(null);
    setSelected(null);
    if (next) await open(next.subjectId);
    void loadQueue();
  }

  async function batchApprove() {
    setBusy(true);
    const r = await opsFetch<{ results: { ok: boolean }[] }>('/api/ops/media/batch-decision', {
      method: 'POST',
      body: { mediaIds: [...checked], reason: s.media.batchReasonDefault },
    });
    setBusy(false);
    setDialog(null);
    if (!r.ok) return setMessage(errorText(r.code, r.detail));
    const ok = r.data.results.filter((x) => x.ok).length;
    setMessage(s.media.batchResult(ok, r.data.results.length - ok));
    setChecked(new Set());
    void loadQueue();
  }

  const toggle = (item: QueueItem) =>
    setChecked((cur) => {
      const next = new Set(cur);
      if (next.has(item.subjectId)) next.delete(item.subjectId);
      else if (next.size < 50) next.add(item.subjectId);
      return next;
    });
  const selectUnflagged = () =>
    setChecked(
      new Set(
        items
          .filter((i) => !isFlagged(i) && i.status === 'pending')
          .slice(0, 50)
          .map((i) => i.subjectId),
      ),
    );

  // Phím tắt có nhãn (T12). Bỏ qua khi đang gõ hoặc đang mở hộp thoại.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (
        dialog ||
        /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey
      )
        return;
      const idx = items.findIndex((i) => i.subjectId === selected);
      const move = (d: number) => {
        const t = items[Math.min(Math.max(idx + d, 0), items.length - 1)];
        if (t) void open(t.subjectId);
      };
      const key = e.key.toLowerCase();
      const reasonOk = form.reason.trim().length >= 5;
      if (key === 'j') move(1);
      else if (key === 'k') move(-1);
      else if (key === 'a' && review?.media.status === 'pending_review' && reasonOk && !busy)
        void decide('approve');
      else if (
        key === 'r' &&
        review?.media.status === 'pending_review' &&
        reasonOk &&
        !busy &&
        (form.rejectCode !== 'P09' || form.note.trim())
      )
        setDialog('reject');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const selectedItem = useMemo(
    () => items.find((i) => i.subjectId === selected),
    [items, selected],
  );
  void selectedItem;

  return (
    <div className="space-y-8">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <section aria-label={s.media.title} className="card-soft p-4">
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <p className="font-bold">{s.media.count(items.length)}</p>
            <label className="flex min-h-touch items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={onlyUnflagged}
                onChange={(e) => setOnlyUnflagged(e.target.checked)}
                className="h-5 w-5"
              />
              {s.media.onlyUnflagged}
            </label>
            <button
              type="button"
              onClick={selectUnflagged}
              className="min-h-touch text-sm font-bold text-accent underline"
            >
              {s.media.selectAll}
            </button>
            {checked.size > 0 && (
              <button
                type="button"
                disabled={busy}
                onClick={() => setDialog('batch')}
                className="min-h-touch rounded-pill bg-ink px-4 text-sm font-bold text-white"
              >
                {s.media.batchApprove(checked.size)}
              </button>
            )}
          </div>
          {error && (
            <p role="alert" className="font-bold text-danger-fg">
              {error}{' '}
              <button type="button" className="underline" onClick={() => void loadQueue()}>
                {s.common.retry}
              </button>
            </p>
          )}
          {!loaded && <p>{s.common.loading}</p>}
          {loaded && !error && items.length === 0 && (
            <p className="py-8 text-center text-neutral-600">{s.media.empty}</p>
          )}
          {items.length > 0 && (
            <MediaQueueTable
              items={items}
              categories={categories}
              selectedId={selected}
              checked={checked}
              now={now}
              onSelect={(i) => void open(i.subjectId)}
              onToggle={toggle}
            />
          )}
          <p className="mt-3 text-xs text-neutral-600">{s.media.shortcuts}</p>
        </section>

        <section aria-label={s.media.photographer} className="card-soft p-4">
          {message && (
            <p role="status" className="mb-3 font-bold text-accent">
              {message}
            </p>
          )}
          {!selected && <p className="py-12 text-center text-neutral-600">{s.media.pickOne}</p>}
          {selected && !review && <p>{s.common.loading}</p>}
          {review && (
            <MediaDetailPanel
              review={review}
              operatorId={operatorId}
              preview={preview}
              form={form}
              busy={busy}
              categoryName={
                review.media.categoryId != null
                  ? categories.get(review.media.categoryId)
                  : undefined
              }
              onForm={setForm}
              onReloadPreview={() => void loadPreview(review.media.id)}
              onClaim={() => void claim()}
              onApprove={() => void decide('approve')}
              onReject={() => setDialog('reject')}
            />
          )}
        </section>
      </div>

      <AppealsPanel />

      <ConfirmDialog
        open={dialog === 'reject'}
        danger
        busy={busy}
        title={s.media.rejectTitle}
        confirmLabel={s.media.rejectConfirm}
        cancelLabel={s.common.cancel}
        onCancel={() => setDialog(null)}
        onConfirm={() => void decide('reject')}
      >
        <p>{s.media.rejectBody}</p>
        <p className="mt-2 font-bold">{s.media.rejectCodes[form.rejectCode]}</p>
      </ConfirmDialog>
      <ConfirmDialog
        open={dialog === 'batch'}
        busy={busy}
        title={s.media.batchTitle}
        confirmLabel={s.media.batchConfirm}
        cancelLabel={s.common.cancel}
        onCancel={() => setDialog(null)}
        onConfirm={() => void batchApprove()}
      >
        <p>{s.media.batchBody(checked.size)}</p>
      </ConfirmDialog>
    </div>
  );
}
