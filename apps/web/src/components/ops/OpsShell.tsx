import Link from 'next/link';
import type { ReactNode } from 'react';
import { opsStrings as s } from '../../strings/ops';
import type { OpsRole } from '../../ops/types';
import { LogoutButton } from './LogoutButton';

const NAV = [
  ['media', '/ops/media', s.nav.media],
  ['verifications', '/ops/verifications', s.nav.verifications],
  ['reports', '/ops/reports', s.nav.reports],
  ['catalogs', '/ops/catalogs', s.nav.catalogs],
  ['audit', '/ops/audit', s.nav.audit],
] as const;

/** T12 OpsScreen: thanh trên (tên hàng chờ, người đăng nhập) + vùng nội dung. Nền kem, không kính. */
export function OpsShell({
  active,
  role,
  children,
}: {
  active: (typeof NAV)[number][0];
  role: OpsRole;
  children: ReactNode;
}) {
  return (
    <div className="backdrop-app min-h-screen">
      <header className="border-b border-divider bg-card-solid">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-4 px-6 py-3">
          <span className="font-display text-lg text-accent">{s.brand}</span>
          <nav aria-label="Khu vận hành" className="flex flex-1 flex-wrap gap-1">
            {NAV.map(([key, href, label]) => (
              <Link
                key={key}
                href={href}
                aria-current={key === active ? 'page' : undefined}
                className={`inline-flex min-h-touch items-center rounded-pill px-4 text-sm font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent ${key === active ? 'bg-ink text-white' : 'text-accent'}`}
              >
                {label}
              </Link>
            ))}
          </nav>
          <span className="text-sm text-neutral-600">{s.roles[role]}</span>
          <LogoutButton />
        </div>
      </header>
      <main id="main" className="mx-auto max-w-7xl px-6 py-6">
        {children}
      </main>
    </div>
  );
}
