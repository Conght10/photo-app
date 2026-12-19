'use client';
import { useCallback, useEffect, useState } from 'react';
import { errorText, opsFetch } from '../../ops/client-fetch';
import { formatDateTime, shortId } from '../../ops/format';
import type { AdminVerificationItem } from '../../ops/trust-types';
import { opsStrings as s } from '../../strings/ops';
import { trustStrings } from '../../strings/ops-trust';
import { VerificationDetail } from './VerificationDetail';

const t = trustStrings.ver;
const PAGE = 20;
const field = 'mt-1 block rounded-inner bg-secondary px-3 py-2 text-base';

type Page = { items: AdminVerificationItem[]; nextCursor?: number | null };

export function VerificationsModeration({ role }: { role: 'moderator' | 'admin' }) {
  const [status, setStatus] = useState('pending');
  const [method, setMethod] = useState('');
  const [cursor, setCursor] = useState(0);
  const [items, setItems] = useState<AdminVerificationItem[]>([]);
  const [next, setNext] = useState<number | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<AdminVerificationItem | null>(null);

  const load = useCallback(async () => {
    const q = new URLSearchParams({ status, cursor: String(cursor) });
    if (method) q.set('method', method);
    const r = await opsFetch<Page>(`/api/ops/verifications?${q}`);
    setLoaded(true);
    if (r.ok) {
      setItems(r.data.items);
      setNext(r.data.nextCursor ?? null);
      setError(null);
    } else setError(errorText(r.code, r.detail));
  }, [status, method, cursor]);

  useEffect(() => {
    void load();
  }, [load]);

  const refilter = (fn: () => void) => {
    fn();
    setCursor(0);
    setSelected(null);
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <section aria-label={t.title} className="card-soft p-4">
        <div className="mb-3 flex flex-wrap gap-3">
          <label className="text-sm font-bold">
            {t.filterStatus}
            <select
              value={status}
              onChange={(e) => refilter(() => setStatus(e.target.value))}
              className={field}
            >
              {Object.entries(t.statuses).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm font-bold">
            {t.filterMethod}
            <select
              value={method}
              onChange={(e) => refilter(() => setMethod(e.target.value))}
              className={field}
            >
              <option value="">{t.any}</option>
              {Object.entries(t.methods).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
        </div>
        {error && (
          <p role="alert" className="font-bold text-danger-fg">
            {error}{' '}
            <button type="button" className="underline" onClick={() => void load()}>
              {s.common.retry}
            </button>
          </p>
        )}
        {!loaded && <p>{s.common.loading}</p>}
        {loaded && !error && items.length === 0 && (
          <p className="py-8 text-center text-neutral-600">{t.empty}</p>
        )}
        {items.length > 0 && (
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="text-section-label">
                <th className="py-2">{t.columns.name}</th>
                <th>{t.columns.status}</th>
                <th>{t.columns.method}</th>
                <th>{t.columns.submitted}</th>
              </tr>
            </thead>
            <tbody>
              {items.map((i) => (
                <tr
                  key={i.verificationId}
                  className={selected?.verificationId === i.verificationId ? 'bg-secondary' : ''}
                >
                  <td className="py-1">
                    <button
                      type="button"
                      onClick={() => setSelected(i)}
                      className="min-h-touch text-left font-bold underline"
                    >
                      {i.displayName || shortId(i.ownerId)}
                    </button>
                  </td>
                  <td>{t.statuses[i.status] ?? i.status}</td>
                  <td>{i.method ? (t.methods[i.method] ?? i.method) : '—'}</td>
                  <td>{i.submittedAt ? formatDateTime(i.submittedAt) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <div className="mt-3 flex gap-3">
          {cursor > 0 && (
            <button
              type="button"
              className="min-h-touch font-bold text-accent underline"
              onClick={() => refilter(() => setCursor(Math.max(0, cursor - PAGE)))}
            >
              {t.prev}
            </button>
          )}
          {next !== null && (
            <button
              type="button"
              className="min-h-touch font-bold text-accent underline"
              onClick={() => {
                setCursor(next);
                setSelected(null);
              }}
            >
              {t.next}
            </button>
          )}
        </div>
      </section>

      <section aria-label={t.eyebrow} className="card-soft p-4">
        {selected ? (
          <VerificationDetail
            key={selected.verificationId}
            item={selected}
            role={role}
            onDone={() => {
              setSelected(null);
              void load();
            }}
          />
        ) : (
          <p className="py-12 text-center text-neutral-600">{t.pickOne}</p>
        )}
      </section>
    </div>
  );
}
