import { OpsShell } from '../../../src/components/ops/OpsShell';
import { ReportsModeration } from '../../../src/components/ops/ReportsModeration';
import { guardPage } from '../../../src/ops/page-guard';
import { trustStrings } from '../../../src/strings/ops-trust';

export const dynamic = 'force-dynamic';

export default async function OpsReportsPage() {
  const { operator } = await guardPage();
  return (
    <OpsShell active="reports" role={operator.role}>
      <p className="text-eyebrow">{trustStrings.rep.eyebrow}</p>
      <h1 className="mb-4 font-display text-3xl text-neutral-900">{trustStrings.rep.title}</h1>
      <ReportsModeration role={operator.role} />
    </OpsShell>
  );
}
