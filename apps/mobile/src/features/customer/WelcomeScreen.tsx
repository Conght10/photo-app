// UI: K0 — chào & chọn chế độ (Intro, biến thể hai lựa chọn). Không gọi RPC; chỉ lưu `app_mode` cục bộ.
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { setAppMode } from '@/data/app-mode-store';
import { signInHref } from '@/lib/sign-in-gate';
import { Button } from '@/ui/Button';
import { Screen } from '@/ui/Screen';
import { TopBarAction } from '@/ui/ScreenTopBar';
import { spacing, text } from '@/ui/tokens';
import { customerScreenStrings } from './strings';

const s = customerScreenStrings.welcome;

export function WelcomeScreen() {
  return (
    <Screen
      topRight={
        <TopBarAction label={s.signIn} onPress={() => router.push(signInHref('account', '/'))} />
      }
    >
      <View style={styles.hero}>
        <Text style={text.eyebrow}>{s.eyebrow}</Text>
        <Text accessibilityRole="header" style={text.titlePushed}>
          {s.title}
        </Text>
      </View>
      <View style={styles.choices}>
        <Button
          size="lg"
          label={s.findPhotographer}
          onPress={() => {
            setAppMode('customer');
            router.replace('/discover');
          }}
        />
        <Button
          size="lg"
          variant="secondary"
          label={s.iAmPhotographer}
          onPress={() => {
            setAppMode('owner');
            router.replace('/login');
          }}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { gap: spacing[2], paddingTop: spacing[8] },
  choices: { gap: spacing[3], paddingTop: spacing[6] },
});
