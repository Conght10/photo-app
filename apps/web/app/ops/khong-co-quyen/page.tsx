import { AuthCard } from '../../../src/components/ops/AuthCard';
import { LogoutButton } from '../../../src/components/ops/LogoutButton';
import { opsStrings as s } from '../../../src/strings/ops';

export const dynamic = 'force-dynamic';

export default function OpsForbiddenPage() {
  return (
    <AuthCard eyebrow={s.login.eyebrow} title={s.forbidden.title}>
      <p className="mb-4 text-base text-neutral-600">{s.forbidden.body}</p>
      <LogoutButton />
    </AuthCard>
  );
}
