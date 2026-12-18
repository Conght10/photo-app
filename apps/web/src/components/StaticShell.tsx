import Link from 'next/link';
import type { ReactNode } from 'react';
import { landingContent } from '../content/landing';

const linkClass =
  'inline-flex min-h-touch items-center font-medium text-accent underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent';

/** Khung chung cho trang tĩnh (landing, điều khoản, quyền riêng tư, xoá tài khoản): nền kem + chân trang. */
export function StaticShell({ children }: { children: ReactNode }) {
  const f = landingContent.footer;
  return (
    <div className="backdrop-customer min-h-screen">
      <div className="mx-auto max-w-xl px-6 pb-10 pt-6">
        <Link
          href="/"
          className="inline-flex min-h-touch items-center font-display text-xl text-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          {landingContent.brand}
        </Link>
        <main id="main">{children}</main>
        <footer className="mt-10 border-t border-divider pt-4">
          <nav aria-label="Liên kết cuối trang" className="flex flex-wrap gap-x-5">
            <Link href="/dieu-khoan" className={linkClass}>
              {f.terms}
            </Link>
            <Link href="/chinh-sach-rieng-tu" className={linkClass}>
              {f.privacy}
            </Link>
            <Link href="/xoa-tai-khoan" className={linkClass}>
              {f.deleteAccount}
            </Link>
          </nav>
          <p className="mt-2 text-sm font-medium text-neutral-600">{f.note}</p>
        </footer>
      </div>
    </div>
  );
}
