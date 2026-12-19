import { useLocalSearchParams } from 'expo-router';
import { AppointmentDetailScreen } from '@/features/customer/AppointmentDetailScreen';

export default function AppointmentRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <AppointmentDetailScreen id={id ?? ''} />;
}
