import { MediaModeration } from '../../../src/components/ops/MediaModeration';
import { OpsShell } from '../../../src/components/ops/OpsShell';
import { guardPage } from '../../../src/ops/page-guard';
import { opsStrings as s } from '../../../src/strings/ops';

export const dynamic = 'force-dynamic';

export default async function OpsMediaPage() {
  const { operator } = await guardPage();
  return (
    <OpsShell active="media" role={operator.role}>
      <p className="text-eyebrow">{s.media.eyebrow}</p>
      <h1 className="mb-4 font-display text-3xl text-neutral-900">{s.media.title}</h1>
      <MediaModeration operatorId={operator.uid} />
    </OpsShell>
  );
}
