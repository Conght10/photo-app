import { useLocalSearchParams } from 'expo-router';
import { WriteReviewScreen } from '@/features/customer/WriteReviewScreen';

export default function WriteReviewRoute() {
  const { bookingId } = useLocalSearchParams<{ bookingId: string }>();
  return <WriteReviewScreen bookingId={bookingId ?? ''} />;
}
