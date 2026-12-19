import { useLocalSearchParams } from 'expo-router';
import { BookingScreen } from '@/features/customer/BookingScreen';

export default function BookRoute() {
  const { slug, package: packageId } = useLocalSearchParams<{ slug: string; package?: string }>();
  return <BookingScreen slug={slug ?? ''} packageId={packageId ?? null} />;
}
