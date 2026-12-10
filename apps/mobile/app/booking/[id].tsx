import { useLocalSearchParams } from 'expo-router';
import { BookingDetailScreen } from '@/features/booking/BookingDetailScreen';

export default function BookingRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <BookingDetailScreen id={id ?? ''} />;
}
