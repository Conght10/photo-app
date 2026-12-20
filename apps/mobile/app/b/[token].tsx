import { Redirect, useLocalSearchParams } from 'expo-router';
import { BookingLinkScreen } from '@/features/customer/BookingLinkScreen';
import { parseBookingToken } from '@/lib/booking-link';

/** Deep link `/b/<token>` (docs/25 §1.4): link lịch web mở thẳng trong app. */
export default function BookingLinkRoute() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const valid = parseBookingToken(token);
  if (!valid) return <Redirect href="/" />;
  return <BookingLinkScreen token={valid} />;
}
