import Link from 'next/link';
import { loadProfile, loadPublicMedia } from '../../../src/server/queries';
import { ProfilePhoto } from '../../../src/components/ProfilePhoto';
import { profileStrings as s } from '../../../src/strings/profile';

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ cursor?: string }>;
};

export default async function PortfolioPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const cursorValue = (await searchParams).cursor ?? '0';
  const cursor = /^\d{1,6}$/.test(cursorValue) ? Number(cursorValue) : -1;
  const [profile, page] = await Promise.all([loadProfile(slug), loadPublicMedia(slug, cursor)]);
  const indexBase = cursor;

  return (
    <main className="backdrop-customer min-h-screen px-4 py-6">
      <div className="mx-auto max-w-xl">
        <Link
          href={`/${slug}`}
          className="inline-flex min-h-touch items-center font-semibold text-accent underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
        >
          {s.backToProfile}
        </Link>
        <h1 className="mt-4 font-display text-title">
          {s.portfolioHeading} · {profile.displayName}
        </h1>
        <ul className="mt-5 grid grid-cols-3 gap-1.5">
          {page.items.map((photo, index) => (
            <li
              key={photo.id}
              className="aspect-square overflow-hidden rounded-xl bg-photoPlaceholder"
            >
              <ProfilePhoto
                src={photo.url}
                alt={s.portfolioAlt(
                  photo.caption,
                  profile.displayName,
                  indexBase + index + 1,
                  profile.sampleCount ?? 0,
                )}
                width={photo.width}
                height={photo.height}
                className="h-full w-full"
              />
            </li>
          ))}
        </ul>
        {page.nextCursor !== null ? (
          <Link
            href={`/${slug}/anh?cursor=${page.nextCursor}`}
            className="mt-5 inline-flex min-h-touch items-center rounded-pill bg-ink px-6 font-bold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
          >
            {s.morePhotos}
          </Link>
        ) : null}
      </div>
    </main>
  );
}
