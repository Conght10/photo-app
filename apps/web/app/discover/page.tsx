import Link from 'next/link';
import { notFound } from 'next/navigation';
import { formatVnd } from '@shotbook/shared';
import { ProfilePhoto } from '../../src/components/ProfilePhoto';
import { ratingView } from '../../src/lib/rating';
import { publicDeps } from '../../src/server/deps';
import { discoveryEnabled, loadDiscoverView, type DiscoverCardView } from '../../src/server/discover-service';
import { discoveryStrings as s } from '../../src/strings/discovery';

export const dynamic = 'force-dynamic';
type SearchParams = Promise<{ q?: string; region?: string; cat?: string; sort?: string }>;

const field = 'min-h-touch rounded-inner border border-divider bg-white px-3';

function Card({ card }: { card: DiscoverCardView }) {
  const rating = ratingView(card.rating);
  const meta = [(card.categoryNames ?? []).join(' · '), (card.regions ?? []).join(', ')].filter(Boolean).join(' · ');
  return (
    <li>
      <Link href={`/${card.slug}`} className="card-soft block p-4" aria-label={s.cardLabel(card.displayName, meta)}>
        <div className="aspect-[16/10] overflow-hidden rounded-inner bg-photoPlaceholder">
          {card.coverUrl ? (
            <ProfilePhoto src={card.coverUrl} alt={s.coverAlt(card.displayName)} width={card.cover?.width ?? 480} height={card.cover?.height ?? 300} className="h-full w-full" />
          ) : null}
        </div>
        <h2 className="mt-3 font-display text-section">{card.displayName}{card.verified ? <span className="sr-only"> ({s.verified})</span> : null}</h2>
        {meta ? <p className="text-sm text-neutral-600">{meta}</p> : null}
        <p className="mt-2 font-semibold">
          {rating === null ? s.noReviews : rating.avg !== null ? `★ ${rating.avg} (${rating.count})` : s.ratingCount(rating.count)}
          {card.minPriceVnd !== undefined ? ` · ${s.from} ${formatVnd(card.minPriceVnd)}` : null}
        </p>
      </Link>
    </li>
  );
}

export default async function DiscoverPage({ searchParams }: { searchParams: SearchParams }) {
  if (!discoveryEnabled(process.env)) notFound();
  const query = await searchParams;
  const view = await loadDiscoverView(publicDeps(), query);
  const regionName = view.catalog?.regions.find((r) => String(r.id) === query.region)?.name;
  const sort = query.sort === 'price_asc' || query.sort === 'price_desc' ? query.sort : 'soonest';
  return (
    <main className="backdrop-customer min-h-screen px-6 py-8">
      <div className="mx-auto max-w-xl">
        <p className="text-eyebrow">{s.brand}</p>
        <h1 className="mt-2 font-display text-title">{s.title}</h1>
        <form className="card-soft mt-5 grid gap-3 p-4" action="/discover">
          <input name="q" defaultValue={query.q} placeholder={s.searchLabel} aria-label={s.searchLabel} maxLength={60} className={field} />
          {view.catalog ? (
            <>
              <label className="grid gap-1 text-sm font-semibold">{s.region}
                <select name="region" defaultValue={query.region ?? ''} className={field}>
                  <option value="">{s.anyRegion}</option>
                  {view.catalog.regions.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                </select>
              </label>
              <label className="grid gap-1 text-sm font-semibold">{s.category}
                <select name="cat" defaultValue={query.cat ?? ''} className={field}>
                  <option value="">{s.anyCategory}</option>
                  {view.catalog.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </label>
            </>
          ) : null}
          <label className="grid gap-1 text-sm font-semibold">{s.sort}
            <select name="sort" defaultValue={sort} className={field}>
              <option value="soonest">{s.soonest}</option>
              <option value="price_asc">{s.lowPrice}</option>
              <option value="price_desc">{s.highPrice}</option>
            </select>
          </label>
          <button className="min-h-touch rounded-pill bg-ink px-5 font-bold text-white">{s.filter}</button>
        </form>
        {view.error ? (
          <div role="alert" className="mt-5">
            <p className="text-sm font-medium text-neutral-600">{s.error}</p>
            <Link href={{ pathname: '/discover', query }} className="mt-2 inline-flex min-h-touch items-center font-semibold text-accent underline">{s.retry}</Link>
          </div>
        ) : view.mode === 'home' ? (
          view.groups.length === 0 ? (
            <p className="mt-5 text-sm font-medium text-neutral-600">{s.emptyHome}</p>
          ) : (
            view.groups.map((g, i) => (
              <section key={`${g.kind}-${i}`} className="mt-6">
                <h2 className="text-section-label">{g.kind === 'weekend' ? s.weekendGroup : (g.name ?? '')}</h2>
                <ul className="mt-3 grid gap-3">{g.items.map((card) => <Card key={card.slug} card={card} />)}</ul>
              </section>
            ))
          )
        ) : view.cards.length === 0 ? (
          <p className="mt-5 text-sm font-medium text-neutral-600">{regionName && !query.cat && !query.q ? s.emptyRegion(regionName) : s.emptyGeneric}</p>
        ) : (
          <ul className="mt-5 grid gap-3">{view.cards.map((card) => <Card key={card.slug} card={card} />)}</ul>
        )}
      </div>
    </main>
  );
}
