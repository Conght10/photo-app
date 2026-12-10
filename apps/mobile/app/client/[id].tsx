import { useLocalSearchParams } from 'expo-router';
import { ClientDetailScreen } from '@/features/clients/ClientDetailScreen';

export default function ClientRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ClientDetailScreen id={id ?? ''} />;
}
