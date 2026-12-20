import Link from 'next/link';
import { notFound } from 'next/navigation';
import { formatVnd } from '@shotbook/shared';
import { readDiscovery } from '../../src/server/discovery-service';
import { discoveryStrings as s } from '../../src/strings/discovery';

export const dynamic = 'force-dynamic';
type SearchParams = Promise<{ area?: string; category?: string; sort?: string }>;

export default async function DiscoverPage({ searchParams }: { searchParams: SearchParams }) {
  if (process.env.PUBLIC_DISCOVERY_ENABLED !== 'true') notFound();
  const query = await searchParams;
  const sort = query.sort === 'price_asc' || query.sort === 'price_desc' ? query.sort : 'soonest';
  const cards = await readDiscovery({ ...(query.area ? { area: query.area } : {}), ...(query.category ? { category: query.category } : {}), sort });
  return <main className="backdrop-customer min-h-screen px-6 py-8"><div className="mx-auto max-w-xl">
    <p className="text-eyebrow">{s.brand}</p><h1 className="mt-2 font-display text-title">{s.title}</h1>
    <form className="card-soft mt-5 grid gap-3 p-4" action="/discover">
      <label className="grid gap-1 text-sm font-semibold">{s.area}<input name="area" defaultValue={query.area} className="min-h-touch rounded-inner border border-divider bg-white px-3" /></label>
      <label className="grid gap-1 text-sm font-semibold">{s.category}<input name="category" defaultValue={query.category} className="min-h-touch rounded-inner border border-divider bg-white px-3" /></label>
      <label className="grid gap-1 text-sm font-semibold">{s.sort}<select name="sort" defaultValue={sort} className="min-h-touch rounded-inner border border-divider bg-white px-3"><option value="soonest">{s.soonest}</option><option value="price_asc">{s.lowPrice}</option><option value="price_desc">{s.highPrice}</option></select></label>
      <button className="min-h-touch rounded-pill bg-ink px-5 font-bold text-white">{s.filter}</button>
    </form>
    {cards.length === 0 ? <p className="mt-5 text-sm font-medium text-neutral-600">{s.empty}</p> : null}
    <ul className="mt-5 grid gap-3">{cards.map((card) => <li key={card.slug}><Link href={`/${card.slug}`} className="card-soft block p-4"><div className="aspect-[16/10] rounded-inner bg-photoPlaceholder" />
      <h2 className="mt-3 font-display text-section">{card.displayName}</h2><p className="text-sm text-neutral-600">{card.category} · {card.area}</p><p className="mt-2 font-semibold">{card.ratingLabel} · {s.from} {formatVnd(card.fromPriceVnd)}</p>
    </Link></li>)}</ul>
  </div></main>;
}
