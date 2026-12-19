import { useLocalSearchParams } from 'expo-router';
import { ReviewsScreen } from '@/features/customer/ReviewsScreen';

export default function ReviewsRoute() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  return <ReviewsScreen slug={slug ?? ''} />;
}
