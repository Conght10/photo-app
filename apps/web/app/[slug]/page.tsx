import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { computeDepositVnd, formatVnd } from '@shotbook/shared';
import { mockProfile } from '../../src/mocks';
import { profileStrings } from '../../src/strings/profile';

export function generateMetadata(): Metadata {
  return {
    title: mockProfile.displayName,
    description: mockProfile.bio,
    openGraph: { title: mockProfile.displayName, description: mockProfile.bio, type: 'profile' },
  };
}

export default async function PhotographerPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (slug !== mockProfile.slug) notFound();
  return (
    <main className="mx-auto max-w-xl space-y-6 p-4 sm:p-6">
      <header className="rounded-card bg-white p-5 shadow-sm">
        <div className="flex items-center gap-4">
          <div
            aria-hidden="true"
            className="grid h-16 w-16 place-items-center rounded-full bg-primary text-2xl font-bold text-white"
          >
            NA
          </div>
          <div>
            <h1 className="text-2xl font-bold">{mockProfile.displayName}</h1>
            <p className="text-neutral-600">{mockProfile.headline}</p>
          </div>
        </div>
        <p className="mt-4 leading-6">{mockProfile.bio}</p>
      </header>
      <section aria-labelledby="packages-heading" className="space-y-3">
        <h2 id="packages-heading" className="text-lg font-bold uppercase">
          {profileStrings.packagesHeading}
        </h2>
        {mockProfile.packages.map((item) => (
          <Link
            key={item.id}
            href={`/${slug}/book/${item.id}`}
            className="block min-h-touch rounded-card bg-white p-4 shadow-sm focus:outline-primary"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-bold">{item.name}</h3>
                <p className="text-sm text-neutral-600">{item.description}</p>
              </div>
              <span aria-hidden="true" className="text-primary">
                ›
              </span>
            </div>
            <p className="mt-3 font-semibold">
              {formatVnd(item.priceVnd)} · {item.durationMin / 60} {profileStrings.duration}
            </p>
            <p className="text-sm text-neutral-600">
              {profileStrings.deposit} {item.depositPercent}% (
              {formatVnd(computeDepositVnd(item.priceVnd, item.depositPercent))})
            </p>
          </Link>
        ))}
      </section>
      <details className="rounded-card bg-white p-4">
        <summary className="min-h-touch cursor-pointer font-semibold">
          {profileStrings.cancellation}
        </summary>
        <p className="mt-2 text-neutral-600">
          {mockProfile.displayName} sẽ trao đổi chính sách huỷ khi xác nhận lịch.
        </p>
      </details>
      <footer className="flex flex-wrap gap-4 text-sm text-neutral-600">
        <span>{profileStrings.report}</span>
        <span>{profileStrings.terms}</span>
      </footer>
    </main>
  );
}
