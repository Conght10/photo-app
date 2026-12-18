import { useLocalSearchParams } from 'expo-router';
import { RescheduleScreen } from '@/features/booking/RescheduleScreen';

export default function RescheduleRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <RescheduleScreen id={id ?? ''} />;
}
