import { useLocalSearchParams } from 'expo-router';
import { ShareScreen } from '@/features/share/ShareScreen';

export default function ShareRoute() {
  const { from } = useLocalSearchParams<{ from?: string }>();
  return <ShareScreen afterSetup={from === 'setup'} />;
}
