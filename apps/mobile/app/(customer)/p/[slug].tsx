import { useLocalSearchParams } from 'expo-router';
import { PhotographerScreen } from '@/features/customer/PhotographerScreen';

export default function PhotographerRoute() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  return <PhotographerScreen slug={slug ?? ''} />;
}
