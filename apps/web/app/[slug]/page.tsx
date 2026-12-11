import type { Metadata } from 'next';
import Link from 'next/link';
import { formatVnd, theme } from '@shotbook/shared';
import { loadProfile } from '../../src/server/queries';
import { profileStrings as s } from '../../src/strings/profile';

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const profile = await loadProfile((await params).slug);
  const description = profile.bio ?? undefined;
  // OG tags để link gửi qua Zalo/Facebook có tên thợ (docs/04).
  return {
    title: profile.displayName,
    ...(description ? { description } : {}),
    openGraph: {
      title: profile.displayName,
      ...(description ? { description } : {}),
      type: 'profile',
    },
  };
}

function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(-2)
    .map((w) => w.charAt(0).toUpperCase())
    .join('');
}

// UI: W1 — nội dung nền trắng đặc; kính chỉ cho thanh giá nổi ở đáy (ADR-016).
export default async function PhotographerPage({ params }: Params) {
  const profile = await loadProfile((await params).slug);
  const { slug, packages } = profile;
  const minPrice = packages.length > 0 ? Math.min(...packages.map((p) => p.priceVnd)) : null;
  const [from, via, to] = theme.color.backdrop;

  return (
    <>
      <main className="mx-auto max-w-xl pb-32">
        <div
          aria-hidden="true"
          className="h-36 sm:h-44"
          style={{ background: `linear-gradient(135deg, ${from}, ${via}, ${to})` }}
        />
        <header className="-mt-10 px-4 sm:px-6">
          <div
            aria-hidden="true"
            className="grid h-20 w-20 place-items-center rounded-full border-4 border-white bg-neutral-100 text-2xl font-semibold text-neutral-800"
          >
            {initials(profile.displayName)}
          </div>
          <h1 className="mt-3 font-display text-3xl">{profile.displayName}</h1>
          {profile.bio ? <p className="mt-3 leading-6 text-neutral-800">{profile.bio}</p> : null}
          <a
            href="#packages-heading"
            className="mt-4 inline-flex min-h-touch items-center justify-center rounded-button bg-primary px-6 font-semibold text-white"
          >
            {s.book}
          </a>
        </header>

        <section aria-labelledby="packages-heading" className="mt-8 space-y-3 px-4 sm:px-6">
          <h2
            id="packages-heading"
            className="text-sm font-semibold uppercase tracking-wide text-neutral-600"
          >
            {s.packagesHeading}
          </h2>
          {packages.length === 0 ? <p className="text-neutral-600">{s.emptyPackages}</p> : null}
          {packages.map((item) => (
            <Link
              key={item.id}
              href={`/${slug}/book/${item.id}`}
              className="block min-h-touch rounded-card border border-neutral-200 bg-white p-4 focus:outline-primary"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-semibold">{item.name}</h3>
                  {item.description ? (
                    <p className="text-sm text-neutral-600">{item.description}</p>
                  ) : null}
                </div>
                <span aria-hidden="true" className="text-neutral-400">
                  ›
                </span>
              </div>
              <p className="mt-3 font-semibold">
                {formatVnd(item.priceVnd)} · {s.hours(item.durationMin)}
              </p>
              {/* Cọc do server tính (compute_deposit_vnd) — một nguồn sự thật với lúc tạo booking (BR-01) */}
              <p className="text-sm text-neutral-600">
                {item.depositVnd > 0
                  ? `${s.deposit} ${item.depositPercent}% (${formatVnd(item.depositVnd)})`
                  : s.noDeposit}
              </p>
            </Link>
          ))}
        </section>

        <details className="mx-4 mt-6 rounded-card border border-neutral-200 bg-white p-4 sm:mx-6">
          <summary className="min-h-touch cursor-pointer font-semibold">{s.cancellation}</summary>
          <p className="mt-2 whitespace-pre-line text-neutral-600">
            {profile.cancelPolicy ?? s.cancellationNote(profile.displayName)}
          </p>
        </details>
        <footer className="mt-6 flex flex-wrap gap-4 px-4 text-sm text-neutral-600 sm:px-6">
          <span>{s.report}</span>
          <span>{s.terms}</span>
        </footer>
      </main>

      {minPrice !== null ? (
        <div className="fixed inset-x-0 bottom-0 px-3 pb-[max(12px,env(safe-area-inset-bottom))]">
          <div className="glass mx-auto flex max-w-xl items-center justify-between gap-3 rounded-[28px] p-2 pl-5 shadow-lg">
            <p className="text-sm leading-tight text-neutral-800">
              {s.fromPrice}{' '}
              <span className="font-semibold text-neutral-900">{formatVnd(minPrice)}</span>{' '}
              {s.perSession}
            </p>
            <a
              href="#packages-heading"
              className="inline-flex min-h-touch items-center rounded-[20px] bg-primary px-5 font-semibold text-white"
            >
              {s.choose}
            </a>
          </div>
        </div>
      ) : null}
    </>
  );
}
