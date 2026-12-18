import type { Metadata } from 'next';
import Link from 'next/link';
import { formatIncludesLines, formatVnd, parseIncludes } from '@shotbook/shared';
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

const footerLink =
  'inline-flex min-h-touch items-center underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent';

const includesLines = (raw: unknown) => formatIncludesLines(parseIncludes(raw));

function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(-2)
    .map((w) => w.charAt(0).toUpperCase())
    .join('');
}

// UI: W1 — ADR-019. Hero trên nền đặc trung tính (không gradient); vệt tím/đào chỉ nằm DƯỚI hero.
// Thẻ gói trong mờ không blur; kính chỉ cho thanh giá nổi ở đáy.
export default async function PhotographerPage({ params }: Params) {
  const profile = await loadProfile((await params).slug);
  const { slug, packages } = profile;
  const minPrice = packages.length > 0 ? Math.min(...packages.map((p) => p.priceVnd)) : null;

  return (
    <div className="backdrop-customer relative min-h-screen overflow-hidden">
      <main className="relative mx-auto max-w-xl px-3 pb-36 pt-3">
        <div
          aria-hidden="true"
          className="grid h-[240px] place-items-center rounded-glass bg-neutral-100 text-5xl font-extrabold text-neutral-600 sm:h-[340px]"
        >
          {initials(profile.displayName)}
        </div>
        <header className="mt-5 px-3">
          <h1 className="font-display text-titleLong leading-9 break-words sm:text-title sm:leading-10">
            {profile.displayName}
          </h1>
          {profile.bio ? (
            <p className="mt-2 text-base leading-[22px] text-neutral-600">{profile.bio}</p>
          ) : null}
          <a
            href="#packages-heading"
            className="mt-4 inline-flex min-h-touch items-center justify-center rounded-pill bg-ink px-6 font-bold text-white active:bg-inkPressed"
          >
            {s.book}
          </a>
        </header>

        <section aria-labelledby="packages-heading" className="mt-6 space-y-3 px-3">
          <h2 id="packages-heading" className="text-section-label scroll-mt-4">
            {s.packagesHeading}
          </h2>
          {packages.length === 0 ? <p className="text-neutral-600">{s.emptyPackages}</p> : null}
          {packages.map((item) => (
            <Link
              key={item.id}
              href={`/${slug}/book/${item.id}`}
              className="card-soft flex min-h-touch flex-col gap-1.5 p-[17px] text-neutral-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
            >
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-[17px] font-bold">{item.name}</h3>
                <span aria-hidden="true" className="text-neutral-600">
                  ›
                </span>
              </div>
              {item.description ? (
                <p className="text-sm font-medium text-neutral-600">{item.description}</p>
              ) : null}
              {includesLines(item.includes).length > 0 ? (
                <ul
                  aria-label={s.includesLabel}
                  className="list-disc pl-5 text-sm font-medium text-neutral-600"
                >
                  {includesLines(item.includes).map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              ) : null}
              <p className="font-display text-xl tracking-[-0.01em] tabular-nums">
                {formatVnd(item.priceVnd)} · {s.hours(item.durationMin)}
              </p>
              {/* Cọc do server tính (compute_deposit_vnd) — một nguồn sự thật với lúc tạo booking (BR-01) */}
              <p className="text-sm font-medium tabular-nums text-neutral-600">
                {item.depositVnd > 0
                  ? `${s.deposit} ${item.depositPercent}% (${formatVnd(item.depositVnd)})`
                  : s.noDeposit}
              </p>
            </Link>
          ))}
        </section>

        <details className="card-soft mx-3 mt-6 p-4">
          <summary className="min-h-touch cursor-pointer font-bold">{s.cancellation}</summary>
          <p className="mt-2 whitespace-pre-line font-medium text-neutral-600">
            {profile.cancelPolicy ?? s.cancellationNote(profile.displayName)}
          </p>
        </details>
        <footer className="mt-6 flex flex-wrap gap-4 px-3 text-sm font-medium text-neutral-600">
          <Link href={`/${slug}/bao-cao`} className={footerLink}>
            {s.report}
          </Link>
          <Link href="/dieu-khoan" className={footerLink}>
            {s.terms}
          </Link>
          <Link href="/chinh-sach-rieng-tu" className={footerLink}>
            {s.privacy}
          </Link>
        </footer>
      </main>

      {minPrice !== null ? (
        <div className="fixed inset-x-0 bottom-0 px-3 pb-[max(12px,env(safe-area-inset-bottom))]">
          <div className="glass mx-auto flex max-w-xl items-center justify-between gap-3 rounded-pill p-2 pl-5">
            <p className="text-xs font-medium leading-tight text-neutral-600">
              {s.fromPrice}{' '}
              <span className="block text-base font-display tabular-nums text-neutral-900">
                {formatVnd(minPrice)} <span className="text-xs font-medium">{s.perSession}</span>
              </span>
            </p>
            <a
              href="#packages-heading"
              className="inline-flex h-14 shrink-0 items-center rounded-pill bg-ink px-7 font-bold text-white active:bg-inkPressed"
            >
              {s.choose}
            </a>
          </div>
        </div>
      ) : null}
    </div>
  );
}
