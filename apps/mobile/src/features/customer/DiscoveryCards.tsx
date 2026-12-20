import { router } from 'expo-router';
import { View } from 'react-native';
import type { DiscoveryCard } from '@/data/customer-discovery-types';
import { PhotographerCard } from '@/ui/PhotographerCard';
import { spacing } from '@/ui/tokens';
import { availabilityLabel } from './discover-filters';
import { discoveryStrings } from './discovery-strings';
import { useSaveToggle } from './use-save-toggle';

const s = discoveryStrings.discover;

/** Thẻ thợ trong K1 / K1a: gắn nút tim (K2b) và chip lịch trống thật. */
export function DiscoveryCardItem({ card }: { card: DiscoveryCard }) {
  const { saved, toggle } = useSaveToggle(card.slug, card.saved ?? false);
  return (
    <PhotographerCard
      name={card.displayName}
      photo={{ uri: card.coverUrl ?? card.avatarUrl ?? '' }}
      categoryLabel={card.categories[0]?.name ?? s.cardCategoryNone}
      areaLabel={card.regions[0]?.name ?? s.cardAreaNone}
      verified={card.verified}
      rating={card.rating}
      fromPriceVnd={card.minPriceVnd}
      availabilityLabel={availabilityLabel(card)}
      saved={saved}
      onToggleSave={toggle}
      onPress={() => router.push(`/p/${card.slug}`)}
    />
  );
}

export function DiscoveryCardList({ items }: { items: readonly DiscoveryCard[] }) {
  return (
    <View style={{ gap: spacing[3] }}>
      {items.map((c) => (
        <DiscoveryCardItem key={c.slug} card={c} />
      ))}
    </View>
  );
}
