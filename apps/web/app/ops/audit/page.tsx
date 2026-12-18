import { AuditTable } from '../../../src/components/ops/AuditTable';
import { OpsShell } from '../../../src/components/ops/OpsShell';
import { listAudit } from '../../../src/ops/admin-service';
import { guardPage } from '../../../src/ops/page-guard';
import { auditQuerySchema } from '../../../src/ops/schemas';
import { opsStrings as s } from '../../../src/strings/ops';

export const dynamic = 'force-dynamic';

export default async function OpsAuditPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { operator, deps } = await guardPage({ minRole: 'admin' });
  const raw = Object.fromEntries(Object.entries(await searchParams).filter(([, v]) => v));
  const q = auditQuerySchema.safeParse(raw);
  const result = q.success ? await listAudit({ deps, operator }, q.data) : null;
  const nextHref =
    result?.ok && result.data.nextCursor
      ? `/ops/audit?${new URLSearchParams({ ...(raw as Record<string, string>), cursor: String(result.data.nextCursor) })}`
      : null;
  const input = 'mt-1 block rounded-inner bg-secondary px-3 py-2 text-sm';
  return (
    <OpsShell active="audit" role={operator.role}>
      <p className="text-eyebrow">{s.audit.eyebrow}</p>
      <h1 className="mb-4 font-display text-3xl text-neutral-900">{s.audit.title}</h1>
      <form method="get" className="card-soft mb-4 flex flex-wrap items-end gap-3 p-4">
        <label className="text-sm font-bold">
          {s.audit.filterAction}
          <input name="action" defaultValue={raw['action']} maxLength={60} className={input} />
        </label>
        <label className="text-sm font-bold">
          {s.audit.filterActor}
          <input name="actorId" defaultValue={raw['actorId']} maxLength={36} className={input} />
        </label>
        <label className="text-sm font-bold">
          {s.audit.filterFrom}
          <input name="from" type="date" defaultValue={raw['from']} className={input} />
        </label>
        <label className="text-sm font-bold">
          {s.audit.filterTo}
          <input name="to" type="date" defaultValue={raw['to']} className={input} />
        </label>
        <button type="submit" className="min-h-touch rounded-pill bg-ink px-5 font-bold text-white">
          {s.audit.apply}
        </button>
        <a
          href="/ops/audit"
          className="inline-flex min-h-touch items-center font-bold text-accent underline"
        >
          {s.audit.reset}
        </a>
      </form>
      <div className="card-soft p-4">
        {!result && (
          <p role="alert" className="font-bold text-danger-fg">
            {s.audit.invalidFilter}
          </p>
        )}
        {result?.ok && <AuditTable rows={result.data.items} nextHref={nextHref} />}
        {result && !result.ok && (
          <p role="alert" className="font-bold text-danger-fg">
            {s.common.errors['generic']}
          </p>
        )}
      </div>
    </OpsShell>
  );
}
