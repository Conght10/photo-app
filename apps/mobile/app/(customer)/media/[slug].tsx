import { useLocalSearchParams } from 'expo-router';
import { MediaScreen } from '@/features/customer/MediaScreen';

export default function MediaRoute() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  return <MediaScreen slug={slug ?? ''} />;
}
