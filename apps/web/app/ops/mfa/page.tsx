import { redirect } from 'next/navigation';
import { AuthCard } from '../../../src/components/ops/AuthCard';
import { MfaForm } from '../../../src/components/ops/MfaForm';
import { guardPage } from '../../../src/ops/page-guard';
import { authorizeOperator } from '../../../src/ops/guard';
import { opsStrings as s } from '../../../src/strings/ops';

export const dynamic = 'force-dynamic';

export default async function OpsMfaPage() {
  // Đủ aal1 + là operator mới được vào bước MFA (người lạ không thiết lập được TOTP).
  const { deps, operator } = await guardPage({ minAal: 'aal1' });
  void operator;
  const done = await authorizeOperator(deps, { host: deps.opsHost ?? null });
  if (done.ok) redirect('/ops/media');
  const factorId = await deps.auth.verifiedTotpFactorId();
  return (
    <AuthCard eyebrow={s.mfa.eyebrow} title={factorId ? s.mfa.verifyTitle : s.mfa.enrolTitle}>
      <MfaForm factorId={factorId} />
    </AuthCard>
  );
}
