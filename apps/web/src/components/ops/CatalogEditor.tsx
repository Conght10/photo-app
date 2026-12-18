'use client';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { errorText, opsFetch } from '../../ops/client-fetch';
import type { CatalogItem } from '../../ops/media-types';
import { opsStrings as s } from '../../strings/ops';
import { ConfirmDialog } from './ConfirmDialog';

type Kind = 'categories' | 'styles' | 'regions';
type Draft = {
  id: number | null;
  name: string;
  slug: string;
  sortOrder: string;
  iconKey: string;
  code: string;
  adminUnitVersion: string;
  active: boolean;
};

const blank = (kind: Kind): Draft => ({
  id: null,
  name: '',
  slug: '',
  sortOrder: '0',
  iconKey: '',
  code: '',
  adminUnitVersion: kind === 'regions' ? '2025' : '',
  active: true,
});
const fromItem = (i: CatalogItem): Draft => ({
  id: i.id,
  name: i.name,
  slug: i.slug,
  sortOrder: String(i.sortOrder),
  iconKey: i.iconKey ?? '',
  code: i.code ?? '',
  adminUnitVersion: i.adminUnitVersion ?? '',
  active: i.active,
});

export function CatalogEditor({
  kind,
  items,
  canEdit,
}: {
  kind: Kind;
  items: CatalogItem[];
  canEdit: boolean;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [reason, setReason] = useState('');
  const [toDisable, setToDisable] = useState<CatalogItem | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const c = s.catalogs;
  const cell = 'p-2 align-top';
  const field = 'mt-1 block w-full rounded-inner bg-secondary px-3 py-2';

  async function save(d: Draft, why: string) {
    setBusy(true);
    setError(null);
    const common = {
      id: d.id,
      slug: d.slug.trim(),
      name: d.name.trim(),
      sortOrder: Number(d.sortOrder),
      active: d.active,
      reason: why.trim(),
    };
    const body =
      kind === 'categories'
        ? { kind, ...common, iconKey: d.iconKey.trim() || null }
        : kind === 'regions'
          ? { kind, ...common, code: d.code.trim(), adminUnitVersion: d.adminUnitVersion.trim() }
          : { kind, ...common };
    const r = await opsFetch('/api/ops/catalog', { method: 'POST', body });
    setBusy(false);
    if (!r.ok) return setError(errorText(r.code, r.detail));
    setDraft(null);
    setToDisable(null);
    setReason('');
    setMessage(c.saved);
    router.refresh();
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (draft) void save(draft, reason);
  }

  return (
    <div className="space-y-4">
      {message && (
        <p role="status" className="font-bold text-accent">
          {message}
        </p>
      )}
      {error && (
        <p role="alert" className="font-bold text-danger-fg">
          {error}
        </p>
      )}
      {!canEdit && <p className="text-sm text-neutral-600">{c.adminOnly}</p>}
      {canEdit && !draft && (
        <button
          type="button"
          onClick={() => setDraft(blank(kind))}
          className="min-h-touch rounded-pill bg-ink px-5 font-bold text-white"
        >
          {c.add}
        </button>
      )}
      {draft && (
        <form onSubmit={submit} className="card-soft grid gap-3 p-4 sm:grid-cols-2">
          <label className="text-sm font-bold">
            {c.nameLabel}
            <input
              required
              maxLength={60}
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              className={field}
            />
          </label>
          <label className="text-sm font-bold">
            {c.slugLabel}
            <input
              required
              maxLength={60}
              pattern="[a-z0-9]+(-[a-z0-9]+)*"
              value={draft.slug}
              onChange={(e) => setDraft({ ...draft, slug: e.target.value })}
              className={field}
            />
          </label>
          <label className="text-sm font-bold">
            {c.orderLabel}
            <input
              type="number"
              required
              value={draft.sortOrder}
              onChange={(e) => setDraft({ ...draft, sortOrder: e.target.value })}
              className={field}
            />
          </label>
          {kind === 'categories' && (
            <label className="text-sm font-bold">
              {c.iconLabel}
              <input
                maxLength={40}
                value={draft.iconKey}
                onChange={(e) => setDraft({ ...draft, iconKey: e.target.value })}
                className={field}
              />
            </label>
          )}
          {kind === 'regions' && (
            <>
              <label className="text-sm font-bold">
                {c.codeLabel}
                <input
                  required
                  maxLength={30}
                  value={draft.code}
                  onChange={(e) => setDraft({ ...draft, code: e.target.value })}
                  className={field}
                />
              </label>
              <label className="text-sm font-bold">
                {c.versionLabel}
                <input
                  required
                  maxLength={20}
                  value={draft.adminUnitVersion}
                  onChange={(e) => setDraft({ ...draft, adminUnitVersion: e.target.value })}
                  className={field}
                />
              </label>
            </>
          )}
          <label className="text-sm font-bold sm:col-span-2">
            {s.common.reason}
            <input
              required
              minLength={5}
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className={field}
            />
          </label>
          <div className="flex gap-3 sm:col-span-2">
            <button
              type="submit"
              disabled={busy}
              className="min-h-touch rounded-pill bg-ink px-5 font-bold text-white disabled:opacity-50"
            >
              {s.common.save}
            </button>
            <button
              type="button"
              onClick={() => setDraft(null)}
              className="min-h-touch px-4 font-bold text-accent"
            >
              {s.common.cancel}
            </button>
          </div>
        </form>
      )}
      {items.length === 0 ? (
        <p className="text-neutral-600">{c.empty}</p>
      ) : (
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="text-section-label">
              <th className={cell}>{c.columns.name}</th>
              {kind === 'regions' && <th className={cell}>{c.columns.code}</th>}
              <th className={cell}>{c.columns.slug}</th>
              <th className={cell}>{c.columns.order}</th>
              <th className={cell}>{c.columns.usage}</th>
              <th className={cell}>{c.columns.active}</th>
              <th className={cell} />
            </tr>
          </thead>
          <tbody>
            {items.map((i) => (
              <tr key={i.id} className="border-t border-divider">
                <td className={`${cell} font-bold`}>{i.name}</td>
                {kind === 'regions' && <td className={cell}>{i.code}</td>}
                <td className={cell}>{i.slug}</td>
                <td className={cell}>{i.sortOrder}</td>
                <td className={cell}>{i.usage}</td>
                <td className={cell}>{i.active ? c.on : c.off}</td>
                <td className={cell}>
                  {canEdit && (
                    <span className="flex gap-3">
                      <button
                        type="button"
                        className="min-h-touch font-bold text-accent underline"
                        onClick={() => setDraft(fromItem(i))}
                      >
                        {c.edit}
                      </button>
                      {i.active ? (
                        <button
                          type="button"
                          className="min-h-touch font-bold text-danger-fg"
                          onClick={() => setToDisable(i)}
                        >
                          {c.disable}
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="min-h-touch font-bold text-accent"
                          onClick={() => {
                            setDraft({ ...fromItem(i), active: true });
                          }}
                        >
                          {c.enable}
                        </button>
                      )}
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <ConfirmDialog
        open={toDisable !== null}
        danger
        busy={busy}
        title={c.disableTitle}
        confirmLabel={c.disableConfirm}
        cancelLabel={s.common.cancel}
        onCancel={() => setToDisable(null)}
        onConfirm={() => {
          if (toDisable)
            void save(
              { ...fromItem(toDisable), active: false },
              reason || `Tắt mục ${toDisable.slug}`,
            );
        }}
      >
        <p>{c.disableBody(toDisable?.usage ?? 0)}</p>
        <label className="mt-3 block text-sm font-bold">
          {s.common.reason}
          <input
            value={reason}
            maxLength={500}
            onChange={(e) => setReason(e.target.value)}
            className={field}
          />
        </label>
      </ConfirmDialog>
    </div>
  );
}
