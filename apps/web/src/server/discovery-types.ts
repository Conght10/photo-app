export type DiscoveryCard = { slug: string; displayName: string; area: string; category: string; coverUrl: string | null; fromPriceVnd: number; ratingLabel: string };
export type DiscoveryQuery = { area?: string; category?: string; sort?: 'soonest' | 'price_asc' | 'price_desc' };
export type DiscoveryReader = (query: DiscoveryQuery) => Promise<DiscoveryCard[]>;
