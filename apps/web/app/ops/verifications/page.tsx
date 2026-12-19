import { OpsShell } from '../../../src/components/ops/OpsShell';
import { VerificationsModeration } from '../../../src/components/ops/VerificationsModeration';
import { guardPage } from '../../../src/ops/page-guard';
import { trustStrings } from '../../../src/strings/ops-trust';

export const dynamic = 'force-dynamic';

export default async function OpsVerificationsPage() {
  const { operator } = await guardPage();
  return (
    <OpsShell active="verifications" role={operator.role}>
      <p className="text-eyebrow">{trustStrings.ver.eyebrow}</p>
      <h1 className="mb-4 font-display text-3xl text-neutral-900">{trustStrings.ver.title}</h1>
      <VerificationsModeration role={operator.role} />
    </OpsShell>
  );
}
