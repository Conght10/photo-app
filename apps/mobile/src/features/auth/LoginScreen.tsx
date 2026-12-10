// UI: M1
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { Screen } from '@/ui/Screen';
import { Body, Title } from '@/ui/Text';
import { spacing } from '@/ui/tokens';
import { EmailOtpFlow } from './EmailOtpFlow';
import { authStrings as s } from './strings';

export function LoginScreen() {
  return (
    <Screen>
      <View style={styles.hero}>
        <Title>{s.appName}</Title>
        <Body muted>{s.tagline}</Body>
      </View>
      {/* Bản xem thử: sau khi xác thực luôn vào thiết lập lần đầu (M2). */}
      <EmailOtpFlow onVerified={() => router.replace('/setup')} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { gap: spacing[1], paddingVertical: spacing[8] },
});
