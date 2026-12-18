import { AuthCard } from '../../../src/components/ops/AuthCard';
import { LoginForm } from '../../../src/components/ops/LoginForm';
import { opsStrings as s } from '../../../src/strings/ops';

export const dynamic = 'force-dynamic';

export default function OpsLoginPage() {
  return (
    <AuthCard eyebrow={s.login.eyebrow} title={s.login.title}>
      <LoginForm />
    </AuthCard>
  );
}
