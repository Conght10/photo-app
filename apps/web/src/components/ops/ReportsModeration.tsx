'use client';
import { useCallback, useEffect, useState } from 'react';
import { errorText, opsFetch } from '../../ops/client-fetch';
import { formatDateTime } from '../../ops/format';
import type { AdminReport } from '../../ops/trust-types';
import { opsStrings as s } from '../../strings/ops';
import { trustStrings } from '../../strings/ops-trust';
import { AppealsPanel } from './AppealsPanel';
import { DirectActions } from './DirectActions';
import { ReportDetail } from './ReportDetail';

const t = trustStrings.rep;
const PAGE = 20;
const field = 'mt-1 block rounded-inner bg-secondary px-3 py-2 text-base';
const SEVERITY_ORDER = { s1: 0, s2: 1, s3: 2 } as const;

type Page = { items: AdminReport[]; nextCursor?: number | null };

export function ReportsModeration({ role }: { role: 'moderator' | 'admin' }) {
  const [status, setStatus] = useState('open');
  const [targetType, setTargetType] = useState('');
  const [severity, setSeverity] = useState('');
  const [cursor, setCursor] = useState(0);
  const [items, setItems] = useState<AdminReport[]>([]);
  const [next, setNext] = useState<number | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<AdminReport | null>(null);

  const load = useCallback(async () => {
    const q = new URLSearchParams({ status, cursor: String(cursor) });
    if (targetType) q.set('targetType', targetType);
    if (severity) q.set('severity', severity);
    const r = await opsFetch<Page>(`/api/ops/reports?${q}`);
    setLoaded(true);
    if (r.ok) {
      setItems(
        [...r.data.items].sort(
          (a, b) =>
            SEVERITY_ORDER[a.severity ?? 's3'] - SEVERITY_ORDER[b.severity ?? 's3'] ||
            a.createdAt.localeCompare(b.createdAt),
        ),
      );
      setNext(r.data.nextCursor ?? null);
      setError(null);
    } else setError(errorText(r.code, r.detail));
  }, [status, targetType, severity, cursor]);

  useEffect(() => {
    void load();
  }, [load]);

  const refilter = (fn: () => void) => {
    fn();
    setCursor(0);
    setSelected(null);
  };
  const select = (label: string, value: string, set: (v: string) => void, opts: Record<string, string>, any: boolean) => (
    <label className="text-sm font-bold">
      {label}
      <select value={value} onChange={(e) => refilter(() => set(e.target.value))} className={field}>
        {any && <option value="">{t.any}</option>}
        {Object.entries(opts).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <div className="space-y-8">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <section aria-label={t.title} className="card-soft p-4">
          <div className="mb-3 flex flex-wrap gap-3">
            {select(t.filterStatus, status, setStatus, t.statuses, false)}
            {select(t.filterType, targetType, setTargetType, t.types, true)}
            {select(t.filterSeverity, severity, setSeverity, t.severities, true)}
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
          <ul className="space-y-1">
            {items.map((r) => (
              <li key={r.reportId}>
                <button
                  type="button"
                  onClick={() => setSelected(r)}
                  className={`min-h-touch w-full rounded-inner p-2 text-left text-sm ${
                    selected?.reportId === r.reportId ? 'bg-secondary' : ''
                  }`}
                >
                  <span className="font-bold">
                    {r.severity ? t.severities[r.severity] : '—'} · {t.types[r.targetType]}
                  </span>
                  <br />
                  {r.reason} · {formatDateTime(r.createdAt)}
                </button>
              </li>
            ))}
          </ul>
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
            <ReportDetail
              key={selected.reportId}
              report={selected}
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
      <DirectActions role={role} />
      <AppealsPanel />
    </div>
  );
}
