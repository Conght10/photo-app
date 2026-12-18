import Link from 'next/link';
import { CatalogEditor } from '../../../src/components/ops/CatalogEditor';
import { OpsShell } from '../../../src/components/ops/OpsShell';
import { listCatalog } from '../../../src/ops/admin-service';
import { guardPage } from '../../../src/ops/page-guard';
import { catalogKindSchema } from '../../../src/ops/schemas';
import { opsStrings as s } from '../../../src/strings/ops';

export const dynamic = 'force-dynamic';

export default async function OpsCatalogsPage({
  searchParams,
}: {
  searchParams: Promise<{ kind?: string }>;
}) {
  const { operator, deps } = await guardPage();
  const parsed = catalogKindSchema.safeParse((await searchParams).kind ?? 'categories');
  const kind = parsed.success ? parsed.data : 'categories';
  const result = await listCatalog({ deps, operator }, kind);
  return (
    <OpsShell active="catalogs" role={operator.role}>
      <p className="text-eyebrow">{s.catalogs.eyebrow}</p>
      <h1 className="mb-4 font-display text-3xl text-neutral-900">{s.catalogs.title}</h1>
      <nav aria-label={s.catalogs.title} className="mb-4 flex gap-2">
        {(['categories', 'styles', 'regions'] as const).map((k) => (
          <Link
            key={k}
            href={`/ops/catalogs?kind=${k}`}
            aria-current={k === kind ? 'page' : undefined}
            className={`inline-flex min-h-touch items-center rounded-pill px-4 text-sm font-bold ${k === kind ? 'bg-ink text-white' : 'bg-secondary text-neutral-900'}`}
          >
            {s.catalogs.kinds[k]}
          </Link>
        ))}
      </nav>
      <div className="card-soft p-4">
        {result.ok ? (
          <CatalogEditor
            key={kind}
            kind={kind}
            items={result.data.items}
            canEdit={operator.role === 'admin'}
          />
        ) : (
          <p role="alert" className="font-bold text-danger-fg">
            {s.common.errors['generic']}
          </p>
        )}
      </div>
    </OpsShell>
  );
}
