import Link from 'next/link';
import { formatDateTime, shortId } from '../../ops/format';
import type { AuditRow } from '../../ops/media-types';
import { opsStrings as s } from '../../strings/ops';

/** Chỉ đọc. `data` đã lọc PII ở server (redactAuditData); hiển thị dạng khoá=giá trị ngắn. */
export function AuditTable({ rows, nextHref }: { rows: AuditRow[]; nextHref: string | null }) {
  const c = s.audit.columns;
  if (rows.length === 0)
    return <p className="py-8 text-center text-neutral-600">{s.audit.empty}</p>;
  return (
    <div className="space-y-3">
      <table className="w-full border-collapse text-left text-sm">
        <thead>
          <tr className="text-section-label">
            <th className="p-2">{c.time}</th>
            <th className="p-2">{c.actor}</th>
            <th className="p-2">{c.action}</th>
            <th className="p-2">{c.subject}</th>
            <th className="p-2">{c.reason}</th>
            <th className="p-2">{c.data}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-t border-divider align-top">
              <td className="p-2">{formatDateTime(r.createdAt)}</td>
              <td className="p-2">{r.actor === 'system' ? s.audit.system : shortId(r.actorId)}</td>
              <td className="p-2 font-bold">{r.action}</td>
              <td className="p-2">{shortId(r.subjectOwnerId)}</td>
              <td className="p-2">{r.reason ?? ''}</td>
              <td className="max-w-xs p-2 text-xs">
                {Object.entries(r.data ?? {})
                  .map(([k, v]) => `${k}=${typeof v === 'object' ? JSON.stringify(v) : String(v)}`)
                  .join(' · ')}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {nextHref && (
        <Link
          href={nextHref}
          className="inline-flex min-h-touch items-center font-bold text-accent underline"
        >
          {s.audit.next}
        </Link>
      )}
    </div>
  );
}
