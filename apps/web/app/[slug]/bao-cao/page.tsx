import type { Metadata } from 'next';
import Link from 'next/link';
import { headers } from 'next/headers';
import { ReportForm } from '../../../src/components/ReportForm';
import { turnstileProps } from '../../../src/lib/web-env';
import { loadProfile } from '../../../src/server/queries';
import { reportStrings as s } from '../../../src/strings/report';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: s.title, robots: { index: false, follow: false } };

// UI: W5 — báo cáo trang thợ (docs/05). Slug không tồn tại → 404 đồng nhất qua loadProfile.
export default async function ReportPage({ params }: { params: Promise<{ slug: string }> }) {
  const profile = await loadProfile((await params).slug);
  const nonce = (await headers()).get('x-nonce') ?? '';
  return (
    <main className="backdrop-customer min-h-screen">
      <div className="mx-auto max-w-xl px-6 pb-10 pt-2">
        <Link
          href={`/${profile.slug}`}
          className="-ml-2 inline-flex min-h-touch items-center px-2 font-bold text-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
        >
          ‹ {s.back}
        </Link>
        <h1 className="mt-1 font-display text-titleLong leading-9">{s.title}</h1>
        <p className="mb-6 mt-2 font-medium text-neutral-600">{s.intro(profile.displayName)}</p>
        <ReportForm
          slug={profile.slug}
          turnstile={turnstileProps(nonce)}
        />
      </div>
    </main>
  );
}
