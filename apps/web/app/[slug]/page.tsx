import type { Metadata } from 'next';
import Link from 'next/link';
import { formatIncludesLines, formatVnd, parseIncludes } from '@shotbook/shared';
import { loadProfile, loadReviews } from '../../src/server/queries';
import { profileStrings as s } from '../../src/strings/profile';
import { ProfilePhoto } from '../../src/components/ProfilePhoto';
import { formatShootMonth, ratingView } from '../../src/lib/rating';

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const profile = await loadProfile((await params).slug);
  const description = profile.bio ?? profile.tagline ?? undefined;
  // OG tags để link gửi qua Zalo/Facebook có tên thợ (docs/04).
  return {
    title: profile.displayName,
    ...(description ? { description } : {}),
    openGraph: {
      title: profile.displayName,
      ...(description ? { description } : {}),
      type: 'profile',
      ...(profile.coverImageUrl ? { images: [profile.coverImageUrl] } : {}),
    },
  };
}

const footerLink =
  'inline-flex min-h-touch items-center underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent';

const includesLines = (raw: unknown) => formatIncludesLines(parseIncludes(raw));

// UI: W1 — ADR-019. Hero trên nền đặc trung tính (không gradient); vệt tím/đào chỉ nằm DƯỚI hero.
// Thẻ gói trong mờ không blur; kính chỉ cho thanh giá nổi ở đáy.
export default async function PhotographerPage({ params }: Params) {
  const profile = await loadProfile((await params).slug);
  const { slug, packages } = profile;
  const reviews = await loadReviews(slug);
  // BR-67: không bao giờ hiện điểm trung bình dưới ngưỡng, dù server gửi gì (ratingView chặn).
  const rating = ratingView(profile.rating);
  const minPrice = packages.length > 0 ? Math.min(...packages.map((p) => p.priceVnd)) : null;

  return (
    <div className="backdrop-customer relative min-h-screen overflow-hidden">
      <main className="relative mx-auto max-w-xl px-3 pb-36 pt-3">
        <div className="relative h-[280px] bg-photoPlaceholder sm:h-[320px]">
          {profile.coverImageUrl ? (
            <ProfilePhoto
              src={profile.coverImageUrl}
              alt={s.coverAlt(profile.displayName)}
              width={profile.cover?.width ?? 1920}
              height={profile.cover?.height ?? 1080}
              className="h-full w-full"
            />
          ) : null}
        </div>
        <header className="relative -mt-7 rounded-t-[28px] bg-[var(--color-cream)] px-6 pt-6">
          <div className="mb-4 flex items-center gap-4">
            {profile.avatarImageUrl ? (
              <ProfilePhoto
                src={profile.avatarImageUrl}
                alt={s.avatarAlt(profile.displayName)}
                width={profile.avatar?.width ?? 480}
                height={profile.avatar?.height ?? 480}
                className="h-16 w-16 shrink-0 rounded-full"
              />
            ) : null}
            <div className="min-w-0">
              <h1 className="font-display break-words text-titleLong leading-9 sm:text-title sm:leading-10">
                {profile.displayName}
              </h1>
              {profile.tagline ? (
                <p className="mt-1 font-medium text-neutral-600">{profile.tagline}</p>
              ) : null}
            </div>
          </div>
          <p className="mt-1 text-sm font-medium text-neutral-600" data-testid="rating-summary">
            {rating === null ? (
              s.noReviews
            ) : rating.avg !== null ? (
              <span aria-label={s.ratingLabel(rating.avg, rating.count)}>
                <span aria-hidden="true">★ </span>
                <span className="font-bold text-neutral-900">{rating.avg}</span> · {s.ratingCount(rating.count)}
              </span>
            ) : (
              s.ratingCount(rating.count)
            )}
          </p>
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

        {profile.regions?.length || profile.categories?.length || profile.styles?.length ? (
          <section className="mt-6 space-y-4 px-6">
            {profile.regions?.length ? (
              <div>
                <h2 className="text-section-label">{s.regionsHeading}</h2>
                <ul className="mt-2 flex flex-wrap gap-2">
                  {profile.regions.map((region) => (
                    <li
                      key={region.id}
                      className="rounded-pill bg-secondary px-3 py-2 text-sm font-medium"
                    >
                      {region.name}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {profile.categories?.length ? (
              <div>
                <h2 className="text-section-label">{s.categoriesHeading}</h2>
                <ul className="mt-2 flex flex-wrap gap-2">
                  {profile.categories.map((category) => (
                    <li
                      key={category.id}
                      className="rounded-pill bg-secondary px-3 py-2 text-sm font-medium"
                    >
                      {category.name}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {profile.styles?.length ? (
              <div>
                <h2 className="text-section-label">{s.stylesHeading}</h2>
                <ul className="mt-2 flex flex-wrap gap-2">
                  {profile.styles.map((style) => (
                    <li
                      key={style.slug}
                      className="rounded-pill bg-secondary px-3 py-2 text-sm font-medium"
                    >
                      {style.name}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </section>
        ) : null}

        {profile.portfolio.length ? (
          <section id="portfolio" aria-labelledby="portfolio-heading" className="mt-7 px-3">
            <h2 id="portfolio-heading" className="text-section-label">
              {s.portfolioHeading}
            </h2>
            <ul className="mt-3 grid grid-cols-3 gap-1.5">
              {profile.portfolio.slice(0, 9).map((photo, index) => (
                <li
                  key={photo.id}
                  className="aspect-square overflow-hidden rounded-xl bg-photoPlaceholder"
                >
                  <ProfilePhoto
                    src={photo.url}
                    alt={s.portfolioAlt(
                      photo.caption,
                      profile.displayName,
                      index + 1,
                      profile.sampleCount ?? profile.portfolio.length,
                    )}
                    width={photo.width}
                    height={photo.height}
                    className="h-full w-full"
                  />
                </li>
              ))}
            </ul>
            {profile.sampleCount && profile.sampleCount > 9 ? (
              <Link
                href={`/${slug}/anh`}
                className="mt-3 inline-flex min-h-touch items-center font-semibold text-accent underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
              >
                {s.allPhotos(profile.sampleCount)}
              </Link>
            ) : null}
          </section>
        ) : null}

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
              {item.requiresApproval ? <p className="text-sm font-medium text-neutral-600">{s.requiresApproval}</p> : null}
            </Link>
          ))}
        </section>

        {reviews && reviews.items.length > 0 ? (
          <section aria-labelledby="reviews-heading" className="mt-6 space-y-3 px-3">
            <h2 id="reviews-heading" className="text-section-label">
              {s.reviewsHeading}
            </h2>
            <ul className="space-y-3">
              {reviews.items.map((review, index) => (
                <li key={`${review.authorDisplay}-${index}`} className="card-soft p-4">
                  <p className="text-sm font-medium text-neutral-600">
                    <span className="font-bold text-neutral-900">{review.authorDisplay}</span>
                    {formatShootMonth(review.shootMonth) ? (
                      <> · {s.shootMonth(formatShootMonth(review.shootMonth) ?? '')}</>
                    ) : null}
                  </p>
                  <p className="mt-1 font-bold tabular-nums" aria-label={`${review.rating} trên 5 sao`}>
                    {'★'.repeat(review.rating)}
                    <span aria-hidden="true" className="text-neutral-600">
                      {'★'.repeat(5 - review.rating)}
                    </span>
                  </p>
                  {review.body ? (
                    <p className="mt-2 whitespace-pre-line text-base leading-[22px]">{review.body}</p>
                  ) : null}
                  {review.ownerReply ? (
                    <div className="mt-3 rounded-xl bg-secondary p-3">
                      <p className="text-xs font-bold text-neutral-600">{s.ownerReply}</p>
                      <p className="mt-1 whitespace-pre-line text-sm font-medium">{review.ownerReply}</p>
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
            <p className="text-sm font-medium text-neutral-600">{s.reviewsNote}</p>
          </section>
        ) : null}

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
