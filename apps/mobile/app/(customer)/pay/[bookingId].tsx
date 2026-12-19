import { useLocalSearchParams } from 'expo-router';
import { PayScreen } from '@/features/customer/PayScreen';

export default function PayRoute() {
  const { bookingId } = useLocalSearchParams<{ bookingId: string }>();
  return <PayScreen bookingId={bookingId ?? ''} />;
}
