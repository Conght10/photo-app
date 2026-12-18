import { OpsShell } from '../../../src/components/ops/OpsShell';
import { guardPage } from '../../../src/ops/page-guard';
import { opsStrings as s } from '../../../src/strings/ops';

export const dynamic = 'force-dynamic';

/** Khung giữ chỗ: chưa có dữ liệu (không bịa bảng); trạng thái "chưa mở" trung thực. */
export default async function OpsVerificationsPage() {
  const { operator } = await guardPage();
  return (
    <OpsShell active="verifications" role={operator.role}>
      <p className="text-eyebrow">{s.later.verifications.eyebrow}</p>
      <h1 className="mb-4 font-display text-3xl text-neutral-900">{s.later.verifications.title}</h1>
      <div className="card-soft p-6 text-neutral-600">{s.later.verifications.body}</div>
    </OpsShell>
  );
}
